import type { Metadata } from "next";
import { Info } from "lucide-react";

import Link from "@/components/shared/link";
import { PageHero } from "@/components/shared/page-hero";
import { ReadingSurface } from "@/components/shared/reading-surface";
import { SITE_DESCRIPTION, SITE_NAME, SITE_NAME_KO, SITE_URL } from "@/lib/seo";

const TITLE = `대곽 개발자 플랫폼 소개 — ${SITE_NAME}(DSHS)`;

export const metadata: Metadata = {
  alternates: { canonical: "/about" },
  title: TITLE,
  description: SITE_DESCRIPTION,
};

// 쿠키를 읽지 않는 정적 소개 페이지 — 검색에서 "대곽"·"DSHS"를 찾는 사람이 처음 닿는 글.
export const dynamic = "force-static";

const FAQ = [
  {
    q: "대곽 개발자 플랫폼이 뭐예요?",
    a: "대구과학고등학교(DSHS, 줄여서 대곽) 학생들이 만든 웹사이트·앱·확장프로그램·CLI·라이브러리를 한곳에 모아 두고 검색하고 써 보고 댓글로 피드백하는 교내 포트폴리오 겸 앱스토어예요. 영문 이름은 DSHS Developer Platform이고 주소는 dshs.dev예요.",
  },
  {
    q: "누가 쓸 수 있어요?",
    a: "프로젝트 둘러보기는 누구나 할 수 있어요. 프로젝트 올리기·댓글·하트는 대구과학고 구글 계정(@ts.hs.kr)으로 로그인한 재학생과 졸업생만 할 수 있어요.",
  },
  {
    q: "내가 만든 프로그램은 어떻게 올려요?",
    a: "로그인한 뒤 '프로젝트 등록하기'에서 이름·종류·플랫폼·링크를 적으면 돼요. 올리면 dshs.dev/내이름 같은 짧은 주소가 생겨요.",
  },
  {
    q: "dshs.dev/이름 말고 내 사이트 주소도 받을 수 있어요?",
    a: "네. '도메인 마련하기'에서 이름.dshs.dev 같은 학생 주소를 받아 내 사이트에 연결할 수 있어요.",
  },
  {
    q: "코딩을 처음 해 봐도 되나요?",
    a: "'나도 개발해볼래!' 가이드가 AI와 함께 코딩하는 법을 단계별로 알려 줘요. 만들어 보고 싶은 게 있으면 '해줘!'에 아이디어를 올려 도와줄 사람을 찾을 수도 있어요.",
  },
] as const;

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "AboutPage",
      "@id": `${SITE_URL}/about`,
      url: `${SITE_URL}/about`,
      name: TITLE,
      isPartOf: { "@type": "WebSite", name: SITE_NAME, alternateName: [SITE_NAME_KO, "대곽", "DSHS"], url: SITE_URL },
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map(({ q, a }) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    },
  ],
};

export default function AboutPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PageHero
        section="explore"
        icon={Info}
        title="대곽 개발자 플랫폼 소개"
        description="대구과학고(DSHS) 학생들이 만든 프로그램을 모아 둔 곳이에요."
      />
      <main className="mx-auto grid max-w-3xl gap-5 bg-white px-6 py-8 *:min-w-0 dark:bg-zinc-950 sm:py-10">
        <ReadingSurface>
          <div className="grid gap-4 text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300">
            <p>
              <strong>대곽 개발자 플랫폼</strong>(DSHS Developer Platform, dshs.dev)은 대구과학고등학교 학생들이 만든
              웹사이트와 앱을 한곳에 모아 공유하고, 검색하고, 피드백을 주고받는 교내 전용 포트폴리오 + 앱스토어예요.
            </p>
            <p>
              <Link href="/explore" className="underline underline-offset-4">대곽 프로젝트 둘러보기</Link>에서 친구들이 만든 프로그램을
              써 볼 수 있고, <Link href="/guide" className="underline underline-offset-4">나도 개발해볼래!</Link>에서 만드는 법을
              배울 수 있어요. <Link href="/haejwo" className="underline underline-offset-4">해줘!</Link>에는 만들고 싶은 아이디어를 올려요.
            </p>
          </div>
        </ReadingSurface>
        <ReadingSurface>
          <h2 className="font-heading mb-4 text-xl font-bold text-zinc-900 dark:text-white">자주 묻는 질문</h2>
          <dl className="grid gap-5">
            {FAQ.map(({ q, a }) => (
              <div key={q}>
                <dt className="font-semibold text-zinc-900 dark:text-white">{q}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300">{a}</dd>
              </div>
            ))}
          </dl>
        </ReadingSurface>
      </main>
    </>
  );
}
