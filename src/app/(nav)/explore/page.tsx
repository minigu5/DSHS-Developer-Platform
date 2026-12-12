export const dynamic = 'force-dynamic';

export const metadata = {
  title: '프로젝트 탐색 — DSHS Developer Platform',
  description: '대구과학고 학생들이 만든 웹사이트·앱·확장프로그램을 찾아보세요.',
  alternates: { canonical: '/explore' },
};

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { ExploreClient } from "@/components/explore/explore-client";
import { isAdminUser } from "@/lib/admin/is-admin";
import type { ProjectCardData } from "@/components/projects/project-card";
import { AWARDS_SELECT } from "@/lib/awards";
import { parseExploreQuery } from "@/lib/explore-query";

// users 는 (*) 로 받지 않는다 — 카드 데이터는 페이지 소스에 실려 비로그인·검색 로봇에게도 간다(이메일 노출).
const PROJECT_SELECT = `
  id,
  slug,
  title,
  short_description,
  types,
  platforms,
  author_role,
  team_name,
  team_icon_url,
  icon_url,
  icon_fit,
  features,
  source_type,
  license_features,
  public_author_id,
  visibility,
  click_count,
  users!projects_public_author_id_fkey (full_name, nickname, avatar_url),
  heart_count,
  project_comments(id),
  ${AWARDS_SELECT}
`;

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // 주소의 검색어·필터·정렬로 첫 화면부터 거른 목록을 그린다(새로고침해도 그대로).
  const initialQuery = parseExploreQuery(await searchParams);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let projects: ProjectCardData[] | null = null;

  if (user && (await isAdminUser())) {
    // 개발자 계정: 모든 프로젝트(공개+비공개) 조회
    const adminClient = createAdminClient();
    const { data } = await adminClient
      .from('projects')
      .select(PROJECT_SELECT)
      .order('created_at', { ascending: false })
      .returns<ProjectCardData[]>();
    projects = data;
  } else {
    // 일반 사용자 / 비로그인: RLS 가 공개 프로젝트 + 허용된 비공개 프로젝트를 자동 필터링
    const { data } = await supabase
      .from('projects')
      .select(PROJECT_SELECT)
      .order('created_at', { ascending: false })
      .returns<ProjectCardData[]>();
    projects = data;
  }

  // "즐겨찾기만" 필터·하트 표시용 내 하트. 개발자 계정도 본인 것만이라 사용자 클라이언트로.
  let myHeartIds: string[] = [];
  if (user) {
    const { data } = await supabase
      .from('project_hearts')
      .select('project_id')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    myHeartIds = (data ?? []).map((h) => h.project_id);
  }

  return (
    <ExploreClient
      initialProjects={projects ?? []}
      initialQuery={initialQuery}
      viewerId={user?.id ?? null}
      myHeartIds={myHeartIds}
    />
  );
}
