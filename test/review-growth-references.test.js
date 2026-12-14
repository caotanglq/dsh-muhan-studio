import { test } from 'node:test'
import assert from 'node:assert/strict'

test('G1 收藏与稿件引用分离', async () => {
  const { referenceKey } = await import('../src/review-growth/references.js')
  assert.notEqual(referenceKey('a:b', 'c'), referenceKey('a', 'b:c'))
  assert.throws(() => referenceKey('', 'l'))
})
