import { test } from 'node:test'
import assert from 'node:assert/strict'
import { editDistance, findSimilar } from './similar.ts'

const items = [
  { slug: 'hwip', title: '휘프' },
  { slug: 'dorm-helper', title: '기숙사 도우미' },
  { slug: 'movie-bridge', title: '영화대교' },
]

test('편집 거리', () => {
  assert.equal(editDistance('abc', 'abc'), 0)
  assert.equal(editDistance('kitten', 'sitting'), 3)
})

test('오타·부분 일치는 찾고 엉뚱한 건 뺀다', () => {
  assert.deepEqual(findSimilar('hwp', items).map((i) => i.slug), ['hwip'])
  assert.deepEqual(findSimilar('dorm', items).map((i) => i.slug), ['dorm-helper'])
  assert.deepEqual(findSimilar('영화', items).map((i) => i.slug), ['movie-bridge'])
  assert.deepEqual(findSimilar('dsdsa', items), [])
})
