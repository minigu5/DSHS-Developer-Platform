import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chatText, parseFeedback } from './schema.ts'

test('내용 앞뒤 공백을 지우고 통과시킨다', () => {
  const r = parseFeedback({ kind: 'bug', content: '  안녕  ' })
  assert.deepEqual(r, { ok: true, data: { kind: 'bug', content: '안녕', pagePath: null } })
})

test('공백뿐인 내용은 거절한다', () => {
  const r = parseFeedback({ kind: 'idea', content: '   \n ' })
  assert.deepEqual(r, { ok: false, error: '내용을 입력해 주세요.' })
})

test('2001자는 거절하고 2000자는 통과시킨다', () => {
  assert.deepEqual(parseFeedback({ kind: 'other', content: 'a'.repeat(2001) }), { ok: false, error: '내용은 2000자까지 쓸 수 있어요.' })
  assert.equal(parseFeedback({ kind: 'other', content: 'a'.repeat(2000) }).ok, true)
})

test('모르는 종류는 거절한다', () => {
  assert.equal(parseFeedback({ kind: 'x', content: '내용' }).ok, false)
})

test('보낸 페이지는 사이트 안 경로만 담는다', () => {
  const ok = parseFeedback({ kind: 'bug', content: 'a', pagePath: '/explore?q=1' })
  assert.equal(ok.ok && ok.data.pagePath, '/explore?q=1')
  const external = parseFeedback({ kind: 'bug', content: 'a', pagePath: 'http://evil.example' })
  assert.equal(external.ok && external.data.pagePath, null)
  const tooLong = parseFeedback({ kind: 'bug', content: 'a', pagePath: '/' + 'a'.repeat(300) })
  assert.equal(tooLong.ok && tooLong.data.pagePath, null)
})

test('알림은 내용을 100자에서 자르고 …을 붙인다', () => {
  const text = chatText({ kind: 'bug', nickname: '철수', content: 'a'.repeat(150), siteUrl: 'https://dshs.dev' })
  assert.equal(text, `[버그] 철수\n${'a'.repeat(100)}…\nhttps://dshs.dev/admin#feedback`)
})

test('알림에서 서식 글자는 무해한 글자로 바꾸고 줄바꿈은 공백으로 만든다', () => {
  const text = chatText({ kind: 'idea', nickname: '_민_', content: '*굵게*\n<b>~x~ `c`', siteUrl: 'https://dshs.dev' })
  assert.equal(text, '[아이디어] ＿민＿\n＊굵게＊ ＜b＞～x～ ˋcˋ\nhttps://dshs.dev/admin#feedback')
})
