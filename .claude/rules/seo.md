---
paths:
  - "src/app/robots.ts"
  - "src/app/sitemap.ts"
  - "src/lib/seo.ts"
  - "src/app/layout.tsx"
---

# 검색 노출(SEO)

- 목표(2026-12-11 사용자): 구글 검색 상단 노출. 탭·검색 제목은 `DSHS Developer Platform — 대곽 개발자 플랫폼`(10월의 "탭 제목은 영문만" 결정을 바꿈, 사용자 선택).
- 주소는 `SITE_URL`(`src/lib/seo.ts`) 고정 — `NEXT_PUBLIC_SITE_URL`을 쓰지 않는다.
- **canonical은 페이지마다** 단다. 루트 레이아웃에 두면 하위 페이지가 물려받아 전부 홈의 사본이 된다. 새 공개 페이지를 만들면 canonical과 `sitemap.ts`를 같이.
- **학생 프로필 `/developers/…`는 noindex, sitemap 제외**(실명·학교 이메일, 2026-12-11 사용자 선택).
- `generateMetadata`는 사용자 키로만 읽는다(비공개 제목 노출 금지), 작성자는 넣지 않는다(익명).
- noindex 페이지를 `robots.ts`에서 막지 말 것 — 막으면 noindex를 못 읽는다.
- **비로그인 화면(= 검색 로봇)에는 학생 이메일을 싣지 않는다**(2026-12-11 사용자 결정, 프로필 제외 — noindex). 화면뿐 아니라 클라이언트 컴포넌트에 넘기는 데이터도: `users (*)` 대신 칸을 적어 읽을 것.
