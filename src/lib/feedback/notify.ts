// 새 의견을 구글 챗 스페이스로 알린다(웹훅). 실패해도 의견 저장에는 영향이 없어서 예외를 던지지 않고 true/false 만 돌려준다.
// 웹훅 주소는 키·토큰이 들어 있는 비밀값(GOOGLE_CHAT_FEEDBACK_WEBHOOK) — 주소·본문을 로그에 남기지 않는다.

import { chatText } from './schema.ts'

const TIMEOUT_MS = 3000

export async function notifyFeedback(
  payload: Parameters<typeof chatText>[0],
  opts: { webhookUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<boolean> {
  const url = opts.webhookUrl ?? process.env.GOOGLE_CHAT_FEEDBACK_WEBHOOK
  if (!url) return false
  const doFetch = opts.fetchImpl ?? fetch
  try {
    const res = await doFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ text: chatText(payload) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) console.error(`[feedback] 챗 알림 실패: HTTP ${res.status}`)
    return res.ok
  } catch (e) {
    console.error(`[feedback] 챗 알림 실패: ${e instanceof Error ? e.name : 'error'}`)
    return false
  }
}
