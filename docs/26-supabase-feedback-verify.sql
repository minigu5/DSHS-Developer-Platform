-- ============================================================
-- 의견 보내기(feedback) 권한·도배 제한 검증 (운영 DB에서 돌려도 안전)
-- ============================================================
-- 실행: supabase db query --linked -f docs/26-supabase-feedback-verify.sql
--
-- 하나의 DO 블록(= 하나의 트랜잭션) 안에서 시험 행을 만들고, 마지막에 항상 RAISE EXCEPTION 으로 끝나 전부 롤백된다.
-- 결과: "VERIFY OK" 면 통과, "VERIFY FAIL ..." 이면 기대값과 실제 로그가 나온다.
-- 개발자 계정이 아닌 @ts.hs.kr 사용자 2명(u, u2)이 users 에 있어야 한다.

DO $verify$
DECLARE
  u      uuid;
  u2     uuid;
  umail  text;
  n      int;
  log    text := '';
  expect text;
BEGIN
  SELECT id, email INTO u, umail FROM public.users WHERE email LIKE '%@ts.hs.kr' AND email <> 'ts250024@ts.hs.kr' ORDER BY created_at LIMIT 1;
  SELECT id INTO u2 FROM public.users WHERE email LIKE '%@ts.hs.kr' AND email <> 'ts250024@ts.hs.kr' AND id <> u ORDER BY created_at LIMIT 1;
  IF u IS NULL OR u2 IS NULL THEN RAISE EXCEPTION 'VERIFY FAIL need two non-developer users'; END IF;

  -- 서비스 키(역할 postgres, uid 없음): 시험 행을 넣을 수 있고 도배 제한을 안 받는다
  FOR n IN 1..6 LOOP
    INSERT INTO public.feedback (user_id, kind, content) VALUES (u2, 'idea', 'zz-verify-service');
  END LOOP;
  log := log || 'service_insert=ok;';

  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'email', umail, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- ① 남의 id 로 INSERT → RLS 와 같은 오류(42501)
  BEGIN
    INSERT INTO public.feedback (user_id, kind, content) VALUES (u2, 'bug', 'zz-verify-other');
    log := log || 'other_id=inserted;';
  EXCEPTION WHEN insufficient_privilege THEN
    log := log || 'other_id=denied;';
  END;

  -- ② 내 의견 5건은 되고 6번째는 도배 제한
  FOR n IN 1..5 LOOP
    INSERT INTO public.feedback (user_id, kind, content, page_path) VALUES (u, 'bug', 'zz-verify-' || n, '/explore');
  END LOOP;
  log := log || 'five=ok;';
  BEGIN
    INSERT INTO public.feedback (user_id, kind, content) VALUES (u, 'bug', 'zz-verify-6');
    log := log || 'sixth=inserted;';
  EXCEPTION WHEN insufficient_privilege THEN
    GET STACKED DIAGNOSTICS expect = MESSAGE_TEXT;
    log := log || 'sixth=' || expect || ';';
  END;

  -- ③ 사용자 키로는 읽을 수 없다(내 것도)
  BEGIN
    PERFORM 1 FROM public.feedback LIMIT 1;
    log := log || 'select=allowed;';
  EXCEPTION WHEN insufficient_privilege THEN
    log := log || 'select=denied;';
  END;

  -- ④ status 를 직접 정한 INSERT 는 칸 권한이 없다 (u2 쪽이 아니라 다른 사람으로 새 시도 — 한도 걸리기 전에 칸 권한이 먼저)
  BEGIN
    INSERT INTO public.feedback (user_id, kind, content, status) VALUES (u, 'bug', 'zz-verify-status', 'done');
    log := log || 'status_col=inserted;';
  EXCEPTION WHEN insufficient_privilege THEN
    log := log || 'status_col=denied;';
  END;

  -- ⑤ 수정·삭제도 못 한다
  BEGIN
    UPDATE public.feedback SET status = 'done' WHERE user_id = u;
    log := log || 'update=allowed;';
  EXCEPTION WHEN insufficient_privilege THEN
    log := log || 'update=denied;';
  END;
  BEGIN
    DELETE FROM public.feedback WHERE user_id = u;
    log := log || 'delete=allowed;';
  EXCEPTION WHEN insufficient_privilege THEN
    log := log || 'delete=denied;';
  END;

  -- ⑥ 비로그인(anon)은 INSERT 못 한다
  EXECUTE 'RESET ROLE';
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
    INSERT INTO public.feedback (user_id, kind, content) VALUES (u, 'bug', 'zz-verify-anon');
    log := log || 'anon=inserted;';
  EXCEPTION WHEN insufficient_privilege THEN
    log := log || 'anon=denied;';
  END;
  EXECUTE 'RESET ROLE';

  expect :=
    'service_insert=ok;other_id=denied;five=ok;sixth=feedback_rate_limited;select=denied;status_col=denied;update=denied;delete=denied;anon=denied;';

  IF log = expect THEN
    RAISE EXCEPTION 'VERIFY OK';
  ELSE
    RAISE EXCEPTION 'VERIFY FAIL expected=% actual=%', expect, log;
  END IF;
END
$verify$;
