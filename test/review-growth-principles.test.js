import { test } from 'node:test'
import assert from 'node:assert/strict'

test('G16 可暂停的个人准则', async () => {
  const { activePrinciples, dismissalKey, normalizePrincipleInput } = await import('../src/review-growth/principles.js')
  const p = { id: 'p', enabled: true, scope: '实测', action: '先展示成果' }
  assert.deepEqual(activePrinciples([p], '实测', new Set()), [p])
  assert.deepEqual(activePrinciples([p], '观点', new Set()), [])
  assert.deepEqual(activePrinciples([p], '', new Set()), [])
  assert.deepEqual(activePrinciples([p], '实测', new Set(['p'])), [])
  assert.deepEqual(activePrinciples([{ ...p, enabled: false }], '实测', new Set()), [])
  assert.deepEqual(activePrinciples([{ ...p, needsReview: true }], '实测', new Set()), [])
  assert.notEqual(dismissalKey('a:b', 'c'), dismissalKey('a', 'b:c'))
  assert.throws(() => normalizePrincipleInput({ name: '好开头', scope: '', action: '先给结果' }))
  assert.equal(normalizePrincipleInput({ name: ' 成果前置 ', scope: ' 工具  实测 ', action: ' 前两段放截图 ' }).scope, '工具 实测')
})
