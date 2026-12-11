// 사이트 URL에서 favicon/대표 이미지를 찾아 검증된 URL을 반환.
// /api/favicon 라우트와 백필·매일 동기화 스크립트가 공유(스크립트가 node로 바로 돌리므로 상대 경로 import).

import { assertSafePublicUrl, fetchPublic } from './ssrf-guard.ts';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/**
 * 그 아이콘을 dshs.dev 화면의 <img>가 실제로 보여 줄 수 있는지. 사이트가 Cross-Origin-Resource-Policy 로
 * 다른 곳에서 쓰는 걸 막으면 서버에서는 200이어도 브라우저에서는 안 뜬다(2026-12-11 scilingo).
 */
export function embeddableFromDshs(corp: string | null, iconUrl: string): boolean {
  const policy = (corp ?? '').trim().toLowerCase();
  if (policy === 'same-origin') return false;
  if (policy !== 'same-site') return true;
  return /(^|\.)dshs\.dev$/.test(new URL(iconUrl).hostname);
}

export async function isImageOk(u: string): Promise<boolean> {
  try {
    const got = await fetchPublic(u, {
      method: 'GET',
      headers: { 'User-Agent': UA, Accept: 'image/*,*/*;q=0.5' },
      signal: AbortSignal.timeout(3500),
    });
    if (!got) return false;
    const res = got.res;
    if (!res.ok) return false;
    if (!embeddableFromDshs(res.headers.get('cross-origin-resource-policy'), got.url.href)) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct) return true;
    if (ct.startsWith('image/')) return true;
    if (ct.startsWith('application/octet-stream')) return true;
    return false;
  } catch {
    return false;
  }
}

// 페이지 URL을 디렉토리 base로 정규화 — 상대 경로 해석을 정확하게.
// 예: https://x.github.io/repo  →  https://x.github.io/repo/
//     https://x.github.io/repo/page.html  →  https://x.github.io/repo/
function toDirectoryBase(u: URL): URL {
  if (u.pathname.endsWith('/')) return u;
  const lastSlash = u.pathname.lastIndexOf('/');
  const lastSeg = u.pathname.slice(lastSlash + 1);
  if (lastSeg.includes('.')) {
    return new URL(u.pathname.slice(0, lastSlash + 1), u.origin);
  }
  return new URL(u.pathname + '/', u.origin);
}

type IconCandidate = { href: string; rel: string; sizes: string; priority: number };

function collectLinkIcons(html: string): IconCandidate[] {
  const results: IconCandidate[] = [];
  const linkRegex = /<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRegex.exec(html)) !== null) {
    const tag = m[0];
    const relMatch = tag.match(/\brel\s*=\s*["']([^"']+)["']/i);
    const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (!relMatch || !hrefMatch) continue;
    const rel = relMatch[1].toLowerCase().trim();
    if (!/(^|\s)(icon|apple-touch-icon(-precomposed)?|shortcut\s+icon|fluid-icon|mask-icon)(\s|$)/.test(rel)) {
      continue;
    }
    const sizes = tag.match(/\bsizes\s*=\s*["']([^"']+)["']/i)?.[1] ?? '';

    let priority = 0;
    if (rel.includes('apple-touch-icon')) priority = 100;
    else if (rel === 'icon') priority = 60;
    else if (rel.includes('shortcut')) priority = 40;
    else if (rel.includes('fluid-icon')) priority = 30;
    else if (rel.includes('mask-icon')) priority = 10;
    const sizeNum = parseInt(sizes.split('x')[0] || '0', 10);
    if (Number.isFinite(sizeNum)) priority += Math.min(sizeNum, 512) / 8;

    results.push({ href: hrefMatch[1], rel, sizes, priority });
  }
  results.sort((a, b) => b.priority - a.priority);
  return results;
}

function findMetaImage(html: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i,
  ];
  for (const p of patterns) {
    const match = html.match(p);
    if (match?.[1]) return match[1];
  }
  return null;
}

// 사이트가 서버 요청을 막을 때 쓰는 공개 favicon 서비스(맨 마지막 후보)
const FALLBACK_SERVICE = /^https:\/\/(www\.google\.com\/s2\/favicons|icons\.duckduckgo\.com\/ip3\/)/;

export function isFallbackFaviconService(u: string): boolean {
  return FALLBACK_SERVICE.test(u);
}

export async function resolveFavicon(rawUrl: string): Promise<string | null> {
  const safeInput = await assertSafePublicUrl(rawUrl);
  if (!safeInput.ok) return null;
  const pageUrl = safeInput.url;

  const candidates: string[] = [];
  let resolveBase = toDirectoryBase(pageUrl);

  try {
    // 리다이렉트는 한 번마다 사설 IP/내부망이 아닌지 확인하며 따라간다(fetchPublic)
    const got = await fetchPublic(pageUrl.href, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ko,en;q=0.8',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!got) return null;
    const res = got.res;
    const finalUrlStr = got.url.href;

    if (res.ok) {
      try {
        resolveBase = toDirectoryBase(new URL(finalUrlStr));
      } catch {
        // 무시
      }

      const html = await res.text();
      const icons = collectLinkIcons(html);
      for (const c of icons) {
        try {
          candidates.push(new URL(c.href, resolveBase).href);
        } catch {
          // 잘못된 href 스킵
        }
      }

      const meta = findMetaImage(html);
      if (meta) {
        try { candidates.push(new URL(meta, resolveBase).href); } catch {}
      }
    }
  } catch {
    // 페이지 fetch 실패 시 폴백으로 진행
  }

  try { candidates.push(new URL('favicon.ico', resolveBase).href); } catch {}
  candidates.push(`${pageUrl.origin}/favicon.ico`);

  // 최후 폴백: 대상 서버가 서버측 요청을 403/차단(WAF·anti-bot)하는 경우
  // (Vercel 서버리스 IP가 데이터센터 대역이라 일부 Cloudflare 보호 사이트에서 막힘 — 2026-09-15 확인)
  // 구글/덕덕고 공개 favicon 서비스로 한 번 더 시도 — 둘의 색인 커버리지가 서로 달라
  // 한쪽만으론 부족함(2026-09-15: omm.run 루트=구글만 보유, 서브도메인=덕덕고만 보유 확인).
  // 사이트 후보가 많아도 공개 서비스 두 개는 잘리지 않게 따로 붙인다
  const services = [
    `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(pageUrl.hostname)}`,
    `https://icons.duckduckgo.com/ip3/${encodeURIComponent(pageUrl.hostname)}.ico`,
  ];

  for (const c of [...[...new Set(candidates)].slice(0, 6), ...services]) {
    if (await isImageOk(c)) return c;
  }

  return null;
}
