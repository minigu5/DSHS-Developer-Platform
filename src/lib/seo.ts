// 검색 엔진용 공통 값. 주소는 환경 변수(NEXT_PUBLIC_SITE_URL)를 쓰지 않는다 —
// 로컬 값(localhost)이 빌드에 박힌 적이 있고, canonical 이 틀리면 색인에서 빠진다.
export const SITE_URL = 'https://dshs.dev'
export const SITE_NAME = 'DSHS Developer Platform'
export const SITE_NAME_KO = '대곽 개발자 플랫폼'
export const SITE_TITLE = `${SITE_NAME} — ${SITE_NAME_KO}`
export const SITE_DESCRIPTION =
  '대곽 개발자 플랫폼 — 대구과학고등학교 학생들이 만든 웹사이트와 앱을 둘러보고, 써 보고, 댓글로 피드백하는 곳이에요.'

const MAX = 160

/** 마크다운을 검색 결과 설명 한 줄로. 앞에서부터 처음으로 글이 남는 값을 쓴다. */
export function metaDescription(...sources: (string | null | undefined)[]): string | undefined {
  for (const source of sources) {
    const text = (source ?? '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]*>/g, ' ')
      .replace(/^\s*([-+*]|\d+\.)\s+/gm, '')
      .replace(/[#>*_`~|]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (text) return text.length > MAX ? `${text.slice(0, MAX - 1)}…` : text
  }
  return undefined
}
