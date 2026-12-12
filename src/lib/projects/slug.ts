// 프로젝트 주소 dshs.dev/<이름> 규칙. DB(migration 20261211100000_project_slug)에도 같은 모양·예약어가 있다 — 바꾸면 둘 다.
// 최상위 경로를 새로 만들면 RESERVED_SLUGS 에 넣어야 한다(slug.test.ts 가 src/app 을 읽어 확인).

import { suggestNameFrom } from '../domains/offer.ts'
import { ROOT_DOMAIN } from '../domains/name.ts'

export const SLUG_MIN = 2
export const SLUG_MAX = 40

export const RESERVED_SLUGS: readonly string[] = [
  // 지금 있는 최상위 경로
  'admin', 'announcements', 'api', 'auth', 'developers', 'domains', 'explore', 'guide', 'guide-wiki', 'haejwo',
  'login', 'me', 'onboarding', 'pending-domain', 'posters', 'privacy', 'projects', 'tips',
  // Cloudflare·Next·검색 로봇이 쓰는 경로와 나중에 쓸 법한 이름
  'cdn-cgi', 'sitemap', 'robots', 'favicon', 'icon', 'logo', 'static', 'assets', 'www', 'about', 'help', 'terms',
  'search', 'settings', 'signup', 'signin', 'signout', 'logout', 'new', 'edit', 'events', 'upload',
]

export type SlugCheck = { ok: true } | { ok: false; reason: 'length' | 'chars' | 'reserved' }

/** 입력칸에서 바로 쓰는 다듬기 — 대문자는 소문자로, 빈칸·밑줄은 '-'로 */
export function normalizeSlug(raw: string): string {
  return raw.toLowerCase().replace(/[\s_]+/g, '-')
}

export function validateSlug(slug: string): SlugCheck {
  if (slug.length < SLUG_MIN || slug.length > SLUG_MAX) return { ok: false, reason: 'length' }
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(slug)) return { ok: false, reason: 'chars' }
  if (RESERVED_SLUGS.includes(slug)) return { ok: false, reason: 'reserved' }
  return { ok: true }
}

export function slugProblem(slug: string): string | null {
  const check = validateSlug(slug)
  if (check.ok) return null
  if (check.reason === 'length') return `${SLUG_MIN}~${SLUG_MAX}자로 적어 주세요.`
  if (check.reason === 'chars') return "영문 소문자·숫자·'-'만 쓸 수 있고, '-'로 시작하거나 끝날 수 없어요."
  return '사이트에서 쓰는 이름이라 고를 수 없어요.'
}

/** 방문 주소에서 이름 예시를 뽑는다 — <이름>.dshs.dev 면 그 이름, 호스트 무료 주소면 도메인 권유와 같은 규칙 */
export function suggestSlug(url: string): string {
  let hostname = ''
  try {
    hostname = new URL(url.trim()).hostname.toLowerCase()
  } catch {
    return ''
  }
  const own = hostname.endsWith(`.${ROOT_DOMAIN}`) ? hostname.slice(0, -ROOT_DOMAIN.length - 1) : null
  const name = own !== null ? own : (suggestNameFrom(url) ?? '')
  return !name.startsWith('xn--') && validateSlug(name).ok ? name : ''
}

/** 영문 이름이면 그대로 주소 예시로 — "My App" → my-app. 한글 등이 섞여 쓸 수 없으면 빈 문자열 */
export function slugFromTitle(title: string): string {
  const slug = normalizeSlug(title.trim()).replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, SLUG_MAX)
  return validateSlug(slug).ok && /^[a-zA-Z0-9\s_-]+$/.test(title.trim()) ? slug : ''
}

/** 프로젝트 상세 주소 — 이름이 있으면 /<이름>, 아직 없는 옛 프로젝트는 /projects/<id>(늘 열린다) */
export function projectPath(project: { id: string; slug: string | null }): string {
  return project.slug ? `/${project.slug}` : `/projects/${project.id}`
}
