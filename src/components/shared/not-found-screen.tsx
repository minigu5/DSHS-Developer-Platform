"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Compass, Home, SearchX } from "lucide-react";

import { PageHero } from "@/components/shared/page-hero";
import Link from "@/components/shared/link";
import { ProjectIcon } from "@/components/projects/project-icon";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { findSimilar } from "@/lib/projects/similar";
import { cn } from "@/lib/utils";

type Candidate = { id: string; slug: string; title: string; icon_url: string | null; icon_fit: unknown };

const PILL = "inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-5 text-sm font-medium";

/**
 * 없는 주소 화면(src/app/(nav)/not-found.tsx, src/app/not-found.tsx 공용).
 * 친 주소(dshs.dev/<이름>)와 비슷한 공개 프로젝트를 브라우저에서 anon 키로 읽어 골라 보여 준다 —
 * 공개 데이터뿐이라 서버를 거칠 필요가 없다(서버 CPU 절약).
 */
export function NotFoundScreen() {
  const pathname = usePathname();
  const typed = decodeURIComponent(pathname.replace(/^\/+|\/+$/g, ""));
  // /<이름> 한 칸짜리만 프로젝트 이름으로 본다(/a/b 같은 건 추천 없이 안내만)
  const guess = typed && !typed.includes("/") ? typed : "";
  const [similar, setSimilar] = useState<Candidate[] | null>(guess ? null : []);

  useEffect(() => {
    if (!guess) return;
    let alive = true;
    createClient()
      .from("projects")
      .select("id, slug, title, icon_url, icon_fit")
      .eq("visibility", "public")
      .not("slug", "is", null)
      .limit(1000)
      .returns<Candidate[]>()
      .then(({ data }) => {
        if (alive) setSimilar(findSimilar(guess, data ?? []));
      });
    return () => {
      alive = false;
    };
  }, [guess]);

  return (
    <>
      <PageHero
        section="explore"
        icon={SearchX}
        title="이 주소에는 아무것도 없어요"
        description="주소를 잘못 쳤거나, 이름이 바뀌었거나, 비공개로 바뀐 프로젝트일 수 있어요."
        actions={
          <>
            <Link href="/" className={cn(PILL, "bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200")}>
              <Home className="h-4 w-4" aria-hidden />
              홈으로
            </Link>
            <Link href="/explore" className={cn(buttonVariants({ variant: "outline" }), PILL, "h-11 border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900")}>
              <Compass className="h-4 w-4" aria-hidden />
              모든 프로젝트 보기
            </Link>
          </>
        }
      >
        {typed && (
          <p
            className="rise mt-6 max-w-full truncate rounded-full border border-zinc-200 bg-white px-4 py-1.5 font-mono text-sm text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
            style={{ "--rise-delay": "240ms" } as CSSProperties}
          >
            dshs.dev/<span className="font-semibold text-zinc-900 dark:text-white">{typed}</span>
          </p>
        )}
      </PageHero>

      <section className="mx-auto max-w-3xl px-6 py-10 sm:py-14" aria-live="polite">
        {similar === null ? (
          <div className="space-y-3" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[72px] rounded-2xl bg-zinc-100 dark:bg-zinc-900" />
            ))}
          </div>
        ) : similar.length > 0 ? (
          <>
            <h2 className="font-heading text-lg font-semibold text-zinc-900 dark:text-white">혹시 이 프로젝트를 찾으셨나요?</h2>
            <ul className="mt-4 space-y-3">
              {similar.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/${p.slug}`}
                    data-quick-id={p.id}
                    className="group flex items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-600"
                  >
                    <ProjectIcon
                      src={p.icon_url}
                      title={p.title}
                      fit={p.icon_fit}
                      decorative
                      className="h-11 w-11 shrink-0 rounded-[22%]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-zinc-900 dark:text-white">{p.title}</span>
                      <span className="block truncate font-mono text-sm text-zinc-500 dark:text-zinc-400">dshs.dev/{p.slug}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-colors group-hover:text-zinc-900 dark:group-hover:text-white" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : guess ? (
          <p className="text-center text-[15px] text-zinc-500 dark:text-zinc-400 break-keep">
            비슷한 이름의 프로젝트도 찾지 못했어요. 위 버튼으로 전체 프로젝트에서 찾아보세요.
          </p>
        ) : null}
      </section>
    </>
  );
}
