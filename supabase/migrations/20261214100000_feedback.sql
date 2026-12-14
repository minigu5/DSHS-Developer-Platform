-- 2026-12-14 의견 보내기
-- 로그인한 학생이 사이트 안에서 개발자에게 버그·아이디어를 보낸다. 읽기·상태 변경은 서비스 키(관리자 화면)만.
--  - 사용자 키는 INSERT 만, 그것도 칸 단위 GRANT(status·created_at 은 못 정함).
--  - 남의 id 로 INSERT 하는 정보 누출을 막으려고 a0_insert_owner 를 먼저 달고(2026-11-20 감사),
--    차단된 사람은 zz_ban_guard 로 막는다.
--  - 도배 제한: 같은 사람이 1시간에 5건까지(a1_rate_limit). 서비스 키·DEFINER 경로는 그대로.
--  - 탈퇴하면 users 행이 지워지며 의견도 CASCADE 로 함께 지워진다(withdraw_account 가 auth.users 를 지움).
-- 검증: docs/26-supabase-feedback-verify.sql (항상 롤백, "VERIFY OK")

CREATE TABLE public.feedback (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('bug', 'idea', 'other')),
  content    text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 2000),
  page_path  text CHECK (page_path IS NULL OR char_length(page_path) <= 300),
  status     text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'seen', 'done')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX feedback_status_created_idx ON public.feedback (status, created_at DESC);
CREATE INDEX feedback_user_created_idx ON public.feedback (user_id, created_at DESC);

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- 정책은 INSERT 하나뿐 — SELECT·UPDATE·DELETE 는 정책이 없어 사용자 키로는 아무것도 못 한다(서비스 키 전용)
CREATE POLICY feedback_insert_own ON public.feedback
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.feedback FROM anon, authenticated;
GRANT INSERT (user_id, kind, content, page_path) ON public.feedback TO authenticated;

-- 도배 제한. DEFINER 라야 RLS 에 막힌 자기 행도 셀 수 있고, 따로 부를 수 있는 함수를 만들지 않아도 된다.
-- 사용자 키 여부는 auth.uid() 로 가린다 — 서비스 키·직접 연결은 uid 가 없어 통과(DEFINER 안에선 current_user 가 소유자라 못 씀).
-- 앞서 도는 a0_insert_owner 가 user_id = auth.uid() 임을 보장한다.
CREATE OR REPLACE FUNCTION public.feedback_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL
     AND (SELECT count(*) FROM public.feedback
           WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'feedback_rate_limited' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER a0_insert_owner BEFORE INSERT ON public.feedback
  FOR EACH ROW EXECUTE FUNCTION public.guard_insert_owner('user_id');
CREATE TRIGGER a1_rate_limit BEFORE INSERT ON public.feedback
  FOR EACH ROW EXECUTE FUNCTION public.feedback_rate_limit();
CREATE TRIGGER zz_ban_guard BEFORE INSERT ON public.feedback
  FOR EACH ROW EXECUTE FUNCTION public.guard_banned_writes('user_id');
