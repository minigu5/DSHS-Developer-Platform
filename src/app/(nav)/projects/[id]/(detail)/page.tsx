export const dynamic = 'force-dynamic';

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { ProjectDetailServer, projectMetadata } from "@/components/projects/project-detail-server";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return projectMetadata((await params).id);
}

// 이름(주소)이 있으면 /<이름> 으로 넘긴다(쿼리 유지). 안 보이는 프로젝트(RLS)는 여기서 그려 404·관리자 보기를 그대로 둔다.
export default async function ProjectByIdPage({ params, searchParams }: Props) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("slug").eq("id", id).maybeSingle();
  if (data?.slug) {
    const query = new URLSearchParams(
      Object.entries(await searchParams).flatMap(([key, value]) => [value].flat().flatMap((v) => (v === undefined ? [] : [[key, v]]))),
    ).toString();
    redirect(`/${data.slug}${query ? `?${query}` : ""}`);
  }
  return <ProjectDetailServer id={id} />;
}
