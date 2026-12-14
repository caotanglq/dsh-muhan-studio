import { test } from 'node:test'
import assert from 'node:assert/strict'

test('G4 创建主尝试，保留其他计划', async () => {
  const { newAttemptFields } = await import('../src/review-growth/attempts.js')
  assert.equal(newAttemptFields('w', 'reads7').adoption, 'pending')
  assert.throws(() => newAttemptFields('w', 'totalLikes'))
})
