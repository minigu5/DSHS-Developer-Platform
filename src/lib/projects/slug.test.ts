import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { normalizeSlug, slugFromTitle, projectPath, RESERVED_SLUGS, suggestSlug, validateSlug } from './slug.ts'

test('다듬기·검사', () => {
  assert.equal(normalizeSlug('DSHS Dev_x'), 'dshs-dev-x')
  assert.equal(validateSlug('hwip').ok, true)
  assert.equal(validateSlug('dshs-dev').ok, true)
  for (const bad of ['a', 'a'.repeat(41), '-ab', 'ab-', '급식', 'a.b', 'a/b', 'AB']) assert.equal(validateSlug(bad).ok, false, bad)
  assert.deepEqual(validateSlug('explore'), { ok: false, reason: 'reserved' })
})

test('방문 주소에서 이름 예시', () => {
  assert.equal(suggestSlug('https://hwip.dshs.dev/'), 'hwip')
  assert.equal(suggestSlug('https://scilingo.netlify.app/'), 'scilingo')
  assert.equal(suggestSlug('https://xn--9d0bw1i8usvmp.dshs.dev/'), '')
  assert.equal(suggestSlug('https://example.com/'), '')
  assert.equal(suggestSlug('아직 쓰는 중'), '')
})

test('영문 제목에서 이름 예시', () => {
  assert.equal(slugFromTitle('My App'), 'my-app')
  assert.equal(slugFromTitle('Stir & Evolve'), '')
  assert.equal(slugFromTitle('급식알리미'), '')
  assert.equal(slugFromTitle('A'), '')
  assert.equal(slugFromTitle('Explore'), '')
})

test('주소 경로', () => {
  assert.equal(projectPath({ id: 'x', slug: 'hwip' }), '/hwip')
  assert.equal(projectPath({ id: 'x', slug: null }), '/projects/x')
})

// route group "(…)" 은 주소에 안 나오니 그 안까지 본다
function topRoutes(dir: URL): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (!e.isDirectory() || e.name.startsWith('[')) return []
    return e.name.startsWith('(') ? topRoutes(new URL(`${e.name}/`, dir)) : [e.name]
  })
}

test('최상위 경로는 모두 예약어', () => {
  const missing = topRoutes(new URL('../../app/', import.meta.url)).filter((r) => r !== 'fonts' && !RESERVED_SLUGS.includes(r))
  assert.deepEqual(missing, [])
})

test('DB 예약어와 같다', () => {
  const sql = readFileSync(new URL('../../../supabase/migrations/20261211100000_project_slug.sql', import.meta.url), 'utf8')
  const list = sql.match(/projects_slug_reserved[\s\S]*?ARRAY\[([\s\S]*?)\]/)?.[1] ?? ''
  assert.deepEqual([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(), [...RESERVED_SLUGS].sort())
})
