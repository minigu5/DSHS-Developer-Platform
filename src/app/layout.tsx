import React from 'react';
import type { Metadata } from 'next';

import { PrivacyGate } from '@/components/privacy/privacy-gate';
import { ThemeProvider } from '@/components/shared/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { PRIVACY_CONSENT_VERSION } from '@/lib/privacy/version';

import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/seo';

import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  // canonical 은 여기 두지 않는다 — 아래 페이지가 물려받아 전부 홈의 사본으로 취급된다.
  openGraph: { siteName: SITE_NAME, locale: 'ko_KR', type: 'website' },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        {/* Supabase DB/Auth·제목 글꼴 연결 사전 준비 (기법 10: 프리커넥트) — fetch·글꼴은 CORS 요청이라 crossOrigin이 있어야 이 연결을 쓴다 */}
        <link rel="preconnect" href="https://aclcleemnsmxyixcfqro.supabase.co" crossOrigin="anonymous" />
        {/* 본문 영문 글꼴(latin)은 거의 모든 화면에서 쓰니 CSS를 읽기 전에 미리 받는다 — next/font가 하던 preload */}
        <link
          rel="preload"
          href="https://aclcleemnsmxyixcfqro.supabase.co/storage/v1/object/public/static/fonts/v1/geist-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* 구글 프로필 사진 도메인 사전 준비 */}
        <link rel="preconnect" href="https://lh3.googleusercontent.com" crossOrigin="anonymous" />
        {/* DNS 조회 사전 캐시 — preconnect 미지원 구형 브라우저 대응 */}
        <link rel="dns-prefetch" href="https://aclcleemnsmxyixcfqro.supabase.co" />
        <link rel="dns-prefetch" href="https://lh3.googleusercontent.com" />
        <link rel="dns-prefetch" href="https://i.ibb.co" />
      </head>
      <body className="flex min-h-full flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {children}
          <PrivacyGate version={PRIVACY_CONSENT_VERSION} />
          <Toaster richColors closeButton position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
