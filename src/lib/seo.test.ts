import { test } from 'node:test'
import assert from 'node:assert/strict'
import { metaDescription } from './seo.ts'

test('마크다운 기호·링크 주소·이미지·코드를 뺀 한 줄', () => {
  assert.equal(
    metaDescription('# 제목\n\n**굵게** [링크](https://a.b) ![그림](x.png) <br>\n```js\nconst a = 1\n```\n- `npm` 항목'),
    '제목 굵게 링크 npm 항목',
  )
})

test('160자를 넘으면 말줄임', () => {
  const out = metaDescription('가'.repeat(300))!
  assert.equal(out.length, 160)
  assert.ok(out.endsWith('…'))
})

test('앞의 값이 비면 다음 값, 모두 비면 undefined', () => {
  assert.equal(metaDescription('', null, '설명'), '설명')
  assert.equal(metaDescription(null, '   ', '![x](y)'), undefined)
})
