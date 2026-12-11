export const dynamic = 'force-dynamic';

import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { isAdminUser } from "@/lib/admin/is-admin";
import { validateSlug } from "@/lib/projects/slug";
import { ProjectDetailServer, projectMetadata } from "@/components/projects/project-detail-server";

type Props = { params: Promise<{ slug: string }> };

// 없는 경로는 모두 여기로 오므로 모양이 아닌 것은 DB 를 안 본다
const projectIdOf = cache(async (slug: string): Promise<string | null> => {
  if (!validateSlug(slug).ok) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("id").eq("slug", slug).maybeSingle();
  if (data) return data.id;
  // 관리자는 남의 비공개 프로젝트도 본다(/projects/<id> 와 같게)
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !(await isAdminUser())) return null;
  const { data: hidden } = await createAdminClient().from("projects").select("id").eq("slug", slug).maybeSingle();
  return hidden?.id ?? null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await projectIdOf((await params).slug);
  return id ? projectMetadata(id) : {};
}

export default async function ProjectBySlugPage({ params }: Props) {
  const id = await projectIdOf((await params).slug);
  if (!id) notFound();
  return <ProjectDetailServer id={id} />;
}
