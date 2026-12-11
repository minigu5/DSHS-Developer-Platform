-- 2026-12-11 프로젝트 주소 dshs.dev/<이름>. 앱 쪽 규칙은 src/lib/projects/slug.ts — 바꾸면 둘 다(slug.test.ts 가 예약어를 비교).
-- 옛 프로젝트는 NULL 이어도 되고 /projects/<id> 는 계속 열린다. 새 등록에서 꼭 받는 건 폼의 몫.

ALTER TABLE public.projects
  ADD COLUMN slug text NULL,
  ADD CONSTRAINT projects_slug_format CHECK (slug IS NULL OR (char_length(slug) BETWEEN 2 AND 40 AND slug ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$')),
  ADD CONSTRAINT projects_slug_reserved CHECK (slug IS NULL OR slug <> ALL (ARRAY['admin', 'announcements', 'api', 'auth', 'developers', 'domains', 'explore', 'guide', 'guide-wiki', 'haejwo', 'login', 'me', 'onboarding', 'pending-domain', 'posters', 'privacy', 'projects', 'tips', 'cdn-cgi', 'sitemap', 'robots', 'favicon', 'icon', 'logo', 'static', 'assets', 'www', 'about', 'help', 'terms', 'search', 'settings', 'signup', 'signin', 'signout', 'logout', 'new', 'edit', 'events', 'upload']));

CREATE UNIQUE INDEX projects_slug_key ON public.projects (slug);

GRANT SELECT (slug) ON public.projects TO anon, authenticated;

-- 등록 폼의 중복 확인 — 비공개 프로젝트는 RLS 에 가려 직접 조회로는 "비어 있음"이 나온다. 쓰는 중인지 여부만 돌려준다.
CREATE FUNCTION public.project_slug_available(p_slug text, p_project_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.projects WHERE slug = p_slug AND id IS DISTINCT FROM p_project_id)
$$;

REVOKE ALL ON FUNCTION public.project_slug_available(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.project_slug_available(text, uuid) TO authenticated;

-- 이미 <이름>.dshs.dev 를 방문 주소로 쓰는 프로젝트는 같은 이름을 채워 준다(겹치면 먼저 등록한 쪽). 나머지는 수정 화면에서 직접.
WITH named AS (
  SELECT DISTINCT ON (name) id, name
  FROM (
    SELECT id, created_at, substring(lower(url) FROM '^https://([a-z0-9][a-z0-9-]*[a-z0-9])\.dshs\.dev/?$') AS name
    FROM public.projects
  ) p
  WHERE name IS NOT NULL AND name NOT LIKE 'xn--%' AND char_length(name) <= 40 AND name <> ALL (ARRAY['admin', 'announcements', 'api', 'auth', 'developers', 'domains', 'explore', 'guide', 'guide-wiki', 'haejwo', 'login', 'me', 'onboarding', 'pending-domain', 'posters', 'privacy', 'projects', 'tips', 'cdn-cgi', 'sitemap', 'robots', 'favicon', 'icon', 'logo', 'static', 'assets', 'www', 'about', 'help', 'terms', 'search', 'settings', 'signup', 'signin', 'signout', 'logout', 'new', 'edit', 'events', 'upload'])
  ORDER BY name, created_at
)
UPDATE public.projects SET slug = named.name FROM named WHERE projects.id = named.id;
