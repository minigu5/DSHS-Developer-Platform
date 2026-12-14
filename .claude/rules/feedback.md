---
paths:
  - "src/lib/feedback/**"
  - "src/components/feedback/**"
  - "src/components/admin/feedback-list.tsx"
  - "supabase/migrations/*feedback*"
  - "docs/26-supabase-feedback-verify.sql"
---

# 의견 보내기 (2026-12-14)

설계 `docs/superpowers/specs/2026-12-14-feedback-design.md`, 계획 `docs/superpowers/plans/2026-12-14-feedback.md`. 계기: 의견 창구가 푸터의 GitHub 이슈뿐이라 GitHub 계정 없는 학생에게 문턱이 높았다.

- **보내기**: 푸터 "의견 보내기"와 프로필 메뉴 항목이 `FeedbackDialog`를 연다. 종류(버그/아이디어/기타) + 내용(2000자) + 지금 보는 페이지 경로(자동). **로그인한 사람만**(비로그인은 로그인 안내), 차단된 사람은 `BannedNotice`. 서버 액션 `sendFeedback`(`src/lib/feedback/actions.ts`)이 `parseFeedback`(`schema.ts`)로 다시 검증 → 사용자 키로 INSERT → 알림. 푸터의 GitHub 이슈 링크는 2026-12-14 사용자 요청으로 없앴다(의견 창구는 이 창 하나).
- **DB** `feedback`(migration `20261214100000_feedback.sql`, 검증 `docs/26-supabase-feedback-verify.sql` — 항상 롤백, "VERIFY OK"): 사용자 키는 **INSERT만**(칸 단위 GRANT `user_id, kind, content, page_path`), 읽기·수정·삭제는 서비스 키뿐. 트리거 `a0_insert_owner`(남의 id 거절) → `a1_rate_limit`(**같은 사람 1시간 5건**, DEFINER + `auth.uid()`로 사용자 키 판별 — 따로 부르는 RPC를 두면 남의 건수가 샌다) → `zz_ban_guard`. 탈퇴하면 `users` CASCADE로 함께 삭제.
- **알림** 구글 챗 웹훅(`notify.ts`): 비밀값 `GOOGLE_CHAT_FEEDBACK_WEBHOOK`(주소에 키·토큰 포함 — 저장소·로그에 쓰지 말 것, 로컬 `.dev.vars`, 운영 `wrangler secret put`). 내용은 `[종류] 닉네임 / 내용 앞 100자 / /admin#feedback` 뿐(실명·이메일 없음). 구글 챗은 `*`·`_`·`~`·`` ` ``·`<>`를 서식으로 읽고 이스케이프가 없어 `chatSafe`가 전각 비슷한 글자로 바꾼다. 3초 제한, **실패·미설정이어도 의견은 저장된 상태**(예외 없이 false). 웹훅은 학교 워크스페이스(@ts.hs.kr) 스페이스에서만 만들 수 있다(개인 gmail 불가). 웹훅이 안 되면 이메일(Resend 등)은 별도 작업.
- **관리자**: `/admin` 「의견」(오늘 확인할 것 아래, `FeedbackList`) — 새 의견이 위, 줄마다 "확인함"·"완료"(`adminSetFeedbackStatus`). `admin_actions` 기록은 안 남긴다(그 표의 `action` CHECK 값을 늘려야 해서 가치 대비 큼). 의견 읽기가 실패해도(배포·migration 순서 엇갈림) `/admin` 전체는 열린다(빈 목록 + 로그).
- **처리방침**(시행일 2026-12-14): 1번 표 "의견을 보낼 때", 위탁 표에 Google LLC(Google Chat 알림), 공개 범위에 "보낸 의견은 관리자만", 파기에 보낸 의견. 의견은 사용자가 직접 보내는 선택 항목이라 재동의 버전은 올리지 않았다(시행 전 공지는 사용자 몫).
- **배포 순서**: migration 먼저(`supabase db push`는 로그인 필요 — `supabase login`), 그다음 코드.
