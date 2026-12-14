import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chatText } from './schema.ts'
import { notifyFeedback } from './notify.ts'

const payload = { kind: 'bug' as const, nickname: '철수', content: '안 돼요', siteUrl: 'https://dshs.dev' }
const URL_ = 'https://chat.example/hook'

test('웹훅에 알림 문구를 JSON으로 보내고 성공이면 true', async () => {
  let seen: { url: string; init: RequestInit } | null = null
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen = { url, init }
    return new Response('{}', { status: 200 })
  }) as unknown as typeof fetch
  assert.equal(await notifyFeedback(payload, { webhookUrl: URL_, fetchImpl }), true)
  assert.equal(seen!.url, URL_)
  assert.equal(seen!.init.method, 'POST')
  assert.deepEqual(JSON.parse(String(seen!.init.body)), { text: chatText(payload) })
})

test('응답이 오류면 false', async () => {
  const fetchImpl = (async () => new Response('no', { status: 500 })) as unknown as typeof fetch
  assert.equal(await notifyFeedback(payload, { webhookUrl: URL_, fetchImpl }), false)
})

test('fetch가 던져도 false', async () => {
  const fetchImpl = (async () => {
    throw new Error('boom')
  }) as unknown as typeof fetch
  assert.equal(await notifyFeedback(payload, { webhookUrl: URL_, fetchImpl }), false)
})

test('주소가 비어 있으면 fetch를 부르지 않고 false', async () => {
  let called = false
  const fetchImpl = (async () => {
    called = true
    return new Response('{}')
  }) as unknown as typeof fetch
  assert.equal(await notifyFeedback(payload, { webhookUrl: '', fetchImpl }), false)
  assert.equal(called, false)
})
