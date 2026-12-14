import { test } from 'node:test'
import assert from 'node:assert/strict'

test('G10 保存判断与不可变快照', async () => {
  const { decisionSnapshot, isDecisionStale, evidenceSignature } = await import('../src/review-growth/decisions.js')
  const x = { id: 'e', adoption: 'used', actual: '首段放结果', primaryMetric: 'reads7', action: '原计划' }
  const pair = { before: 3, after: 7, delta: 4 }
  const record = decisionSnapshot(x, pair, 'repeat', '再试一次')
  pair.after = 99
  assert.equal(record.pair.after, 7)
  assert.equal(record.basis, 'data')
  assert.equal(decisionSnapshot(x, null, 'observe', '等明细').basis, 'self')
  assert.throws(() => decisionSnapshot({ ...x, adoption: 'pending' }, pair, 'repeat', 'ok'))
  assert.throws(() => decisionSnapshot(x, pair, 'bad', 'ok'))
  assert.throws(() => decisionSnapshot(x, pair, 'repeat', 'a'.repeat(501)))

  // 单纯导入时间不同但窗口与数值相同：不标过时；数值变化才标过时
  const frozen = decisionSnapshot(x, { before: 700, after: 900, delta: 200 }, 'repeat', '有帮助', {
    sourceWindow: { reads: 700, shares: 7, shareRate: 0.01, dates: ['2026-11-01'] },
    targetWindow: { reads: 900, shares: 9, shareRate: 0.01, dates: ['2026-11-10'] },
  })
  assert.equal(isDecisionStale(frozen, {
    currentPair: { before: 700, after: 900, delta: 200 },
    sourceWindow: { reads: 700, shares: 7, shareRate: 0.01, dates: ['2026-11-01'] },
    targetWindow: { reads: 900, shares: 9, shareRate: 0.01, dates: ['2026-11-10'] },
  }), false)
  assert.equal(isDecisionStale(frozen, {
    currentPair: { before: 700, after: 950, delta: 250 },
    sourceWindow: { reads: 700, shares: 7, shareRate: 0.01, dates: ['2026-11-01'] },
    targetWindow: { reads: 950, shares: 9, shareRate: 9 / 950, dates: ['2026-11-10'] },
  }), true)
  assert.equal(
    evidenceSignature({ primaryMetric: 'reads7', pair: { before: 700, after: 900, delta: 200 } }),
    evidenceSignature({ primaryMetric: 'reads7', pair: { before: 700, after: 900, delta: 200 } }),
  )
})
