import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/seo';

// noindex 를 단 페이지는 여기서 막지 않는다 — 막으면 구글이 noindex 를 읽지 못한다.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/auth/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
