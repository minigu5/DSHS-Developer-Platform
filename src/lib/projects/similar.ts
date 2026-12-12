// 없는 주소(dshs.dev/<오타>)를 쳤을 때 비슷한 프로젝트를 고르는 규칙. 브라우저에서 돌린다(서버 CPU 절약).

export type SimilarCandidate = { slug: string; title: string }

/** 편집 거리(글자 하나 넣기·빼기·바꾸기 횟수) */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9가-힣]/g, '')

/** 0(전혀 다름)~1(같음). 이름·제목 중 더 가까운 쪽 */
export function similarity(query: string, candidate: SimilarCandidate): number {
  const q = squash(query)
  if (!q) return 0
  let best = 0
  for (const target of [squash(candidate.slug), squash(candidate.title)]) {
    if (!target) continue
    let score = 1 - editDistance(q, target) / Math.max(q.length, target.length)
    // 한쪽이 다른 쪽을 포함하면(hwip → hwip-timer) 비슷한 것으로 본다. 너무 짧은 글자는 우연이라 제외
    if (q.length >= 3 && (target.includes(q) || q.includes(target))) {
      score = Math.max(score, 0.6 + 0.4 * (Math.min(q.length, target.length) / Math.max(q.length, target.length)))
    }
    best = Math.max(best, score)
  }
  return best
}

/** 비슷한 순으로 최대 limit 개. 기준(0.5) 미만이면 뺀다 — 엉뚱한 걸 권하느니 안 권한다 */
export function findSimilar<T extends SimilarCandidate>(query: string, items: readonly T[], limit = 4, min = 0.5): T[] {
  return items
    .map((item) => ({ item, score: similarity(query, item) }))
    .filter((x) => x.score >= min)
    .sort((a, b) => b.score - a.score || a.item.slug.localeCompare(b.item.slug))
    .slice(0, limit)
    .map((x) => x.item)
}
