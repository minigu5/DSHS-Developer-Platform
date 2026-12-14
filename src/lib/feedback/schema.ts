// 의견 보내기 — 입력 검증과 구글 챗 알림 문구. 순수 함수만(테스트 대상, 서버·클라이언트 어디서든 import).

import { z } from 'zod'

export const FEEDBACK_KINDS = ['bug', 'idea', 'other'] as const
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]

export const FEEDBACK_KIND_LABEL: Record<FeedbackKind, string> = {
  bug: '버그',
  idea: '아이디어',
  other: '기타',
}

export const FEEDBACK_MAX_LENGTH = 2000
const PAGE_PATH_MAX = 300
const PREVIEW_LENGTH = 100

const ContentSchema = z
  .string()
  .trim()
  .min(1, '내용을 입력해 주세요.')
  .max(FEEDBACK_MAX_LENGTH, `내용은 ${FEEDBACK_MAX_LENGTH}자까지 쓸 수 있어요.`)

export type ParsedFeedback = { kind: FeedbackKind; content: string; pagePath: string | null }

export function parseFeedback(input: {
  kind: string
  content: string
  pagePath?: string
}): { ok: true; data: ParsedFeedback } | { ok: false; error: string } {
  const kind = FEEDBACK_KINDS.find((k) => k === input.kind)
  if (!kind) return { ok: false, error: '종류를 골라 주세요.' }

  const content = ContentSchema.safeParse(input.content)
  if (!content.success) return { ok: false, error: content.error.issues[0]?.message ?? '내용을 확인해 주세요.' }

  // 사이트 안 경로(/로 시작, //로 시작하는 외부 주소 모양은 제외)만 담고, 아니면 버린다 — 거절하지는 않는다
  const raw = input.pagePath
  const pagePath = raw && raw.startsWith('/') && !raw.startsWith('//') && raw.length <= PAGE_PATH_MAX ? raw : null

  return { ok: true, data: { kind, content: content.data, pagePath } }
}

// 구글 챗 텍스트는 *굵게*·_기울임_·~취소선~·`코드`·<링크> 를 서식으로 읽고 백슬래시 이스케이프가 없어서, 모양이 같은 다른 글자로 바꾼다.
const CHAT_SAFE: Record<string, string> = { '*': '＊', _: '＿', '~': '～', '`': 'ˋ', '<': '＜', '>': '＞' }

function chatSafe(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ').replace(/[*_~`<>]/g, (c) => CHAT_SAFE[c])
}

export function chatText(p: { kind: FeedbackKind; nickname: string; content: string; siteUrl: string }): string {
  const flat = chatSafe(p.content).trim()
  const preview = flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH)}…` : flat
  return `[${FEEDBACK_KIND_LABEL[p.kind]}] ${chatSafe(p.nickname)}\n${preview}\n${p.siteUrl}/admin#feedback`
}
