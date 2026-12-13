import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';

import { projectPath } from '@/lib/projects/slug';
import { SITE_URL } from '@/lib/seo';
import type { Database } from '@/lib/types';

export const dynamic = 'force-dynamic';

// 쿠키 없는 anon 키로만 읽는다 — RLS 가 비공개를 거르므로 로그인한 사람이 받아도 공개 글만 실린다.
// 학생 프로필(/developers/…)은 싣지 않는다(실명·이메일, noindex).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const [projects, ideas, announcements] = await Promise.all([
    supabase.from('projects').select('id, slug, updated_at').eq('visibility', 'public'),
    supabase.from('ideas').select('id, created_at'),
    supabase.from('announcements').select('id, updated_at'),
  ]);
  // 빈 목록을 200 으로 주면 구글이 페이지가 사라졌다고 본다 — 실패는 실패로.
  const error = projects.error ?? ideas.error ?? announcements.error;
  if (error) throw new Error(`sitemap: ${error.message}`);

  const pages = ['/', '/explore', '/guide', '/haejwo', '/announcements', '/about', '/privacy'];
  return [
    ...pages.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...(projects.data ?? []).map((p) => ({ url: `${SITE_URL}${projectPath(p)}`, lastModified: p.updated_at })),
    ...(ideas.data ?? []).map((i) => ({ url: `${SITE_URL}/haejwo/${i.id}`, lastModified: i.created_at })),
    ...(announcements.data ?? []).map((a) => ({ url: `${SITE_URL}/announcements/${a.id}`, lastModified: a.updated_at })),
  ];
}
