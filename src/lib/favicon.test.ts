import { test } from 'node:test'
import assert from 'node:assert/strict'
import { embeddableFromDshs } from './favicon.ts'

test('CORP 헤더가 없거나 cross-origin 이면 쓸 수 있다', () => {
  assert.equal(embeddableFromDshs(null, 'https://a.netlify.app/i.png'), true)
  assert.equal(embeddableFromDshs('cross-origin', 'https://a.netlify.app/i.png'), true)
})

test('same-origin 아이콘은 dshs.dev 화면에서 안 뜬다', () => {
  assert.equal(embeddableFromDshs('same-origin', 'https://scilingo.netlify.app/apple-touch-icon.png'), false)
  assert.equal(embeddableFromDshs(' Same-Origin ', 'https://x.dshs.dev/i.png'), false)
})

test('same-site 는 dshs.dev 와 그 아래 주소만', () => {
  assert.equal(embeddableFromDshs('same-site', 'https://omm.dshs.dev/i.png'), true)
  assert.equal(embeddableFromDshs('same-site', 'https://dshs.dev/i.png'), true)
  assert.equal(embeddableFromDshs('same-site', 'https://a.netlify.app/i.png'), false)
  assert.equal(embeddableFromDshs('same-site', 'https://evildshs.dev/i.png'), false)
})
