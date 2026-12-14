import { test } from 'node:test'
import assert from 'node:assert/strict'

function makeDaily(publishedAt, days = 7, { reads = 10, shares = 1, channel = '全部' } = {}) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(`${publishedAt}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + i)
    return { date: d.toISOString().slice(0, 10), channel, reads, shares }
  })
}

test('G8 统一首七天对照与缺失原因', async () => {
  const { compareWeek } = await import('../src/review-growth/comparison.js')
  const d = {
    publishedAt: '2026-12-29',
    daily: makeDaily('2026-12-29', 7, { reads: 10, shares: 1 }),
  }
  assert.equal(compareWeek(d, d, 'shareRate').delta, 0)
  assert.equal(compareWeek(d, { ...d, daily: d.daily.slice(1) }, 'reads7').reason, '新稿缺首周数据')
  assert.equal(compareWeek(d, d, 'completion').delta, null)
})

test('G8 扩展：跨月跨年、零阅读、缺分享、缺具体日期、重复冲突日、其他渠道混入、同稿排除与多候选歧义', async () => {
  const { compareWeek, missingWeekDates, resolveExperimentPair, formatMetricDelta } = await import('../src/review-growth/comparison.js')

  // 跨年（2026-12-29 至 2027-01-04）+ 混入其他渠道
  const crossYearA = {
    key: 'detA', articleKey: 'artA', draftId: 'dA', publishedAt: '2026-12-29', importedAt: '2027-01-10T00:00:00Z',
    daily: [
      ...makeDaily('2026-12-29', 7, { reads: 100, shares: 6 }),
      { date: '2026-12-29', channel: '朋友圈', reads: 999, shares: 99 },
    ],
  }
  const crossYearB = {
    key: 'detB', articleKey: 'artB', draftId: 'dB', publishedAt: '2027-01-28', importedAt: '2027-02-10T00:00:00Z',
    daily: makeDaily('2027-01-28', 7, { reads: 200, shares: 10 }),
  }
  const readsCmp = compareWeek(crossYearA, crossYearB, 'reads7')
  assert.equal(readsCmp.before, 700)
  assert.equal(readsCmp.after, 1400)
  assert.equal(readsCmp.delta, 700)
  assert.equal(formatMetricDelta('reads7', readsCmp.delta), '+700')

  const shareCmp = compareWeek(crossYearA, crossYearB, 'shareRate')
  assert.equal(Number((shareCmp.delta * 100).toFixed(2)), -1)
  assert.equal(formatMetricDelta('shareRate', shareCmp.delta), '−1.00 个百分点')

  // 正常零阅读：reads7 正常算 0，shareRate 因分母为零不算差值
  const zeroReads = { publishedAt: '2026-12-01', daily: makeDaily('2026-12-01', 7, { reads: 0, shares: 0 }) }
  assert.equal(compareWeek(crossYearA, zeroReads, 'reads7').delta, -700)
  assert.equal(compareWeek(crossYearA, zeroReads, 'shareRate').delta, null)
  assert.equal(compareWeek(crossYearA, zeroReads, 'shareRate').reason, '分享数据缺失或阅读为零')

  // 缺分享字段
  const noShares = { publishedAt: '2026-12-01', daily: makeDaily('2026-12-01', 7, { reads: 10, shares: null }) }
  assert.equal(compareWeek(crossYearA, noShares, 'shareRate').reason, '分享数据缺失或阅读为零')

  // 缺第 7 天：列出具体缺日
  const missingDay7 = { publishedAt: '2026-12-29', daily: makeDaily('2026-12-29', 6, { reads: 10, shares: 1 }) }
  const miss = missingWeekDates(crossYearA, missingDay7)
  assert.deepEqual(miss.targetMissing, ['2027-01-04'])
  assert.match(miss.reason, /2027-01-04/)

  // 同一天多个「全部」渠道行值冲突：不算差值
  const conflict = {
    publishedAt: '2026-12-29',
    daily: [
      ...makeDaily('2026-12-29', 7, { reads: 10, shares: 1 }),
      { date: '2026-12-30', channel: '全部', reads: 99, shares: 1 },
    ],
  }
  const conflictCmp = compareWeek(crossYearA, conflict, 'reads7')
  assert.equal(conflictCmp.delta, null)
  assert.deepEqual(conflictCmp.targetConflicts, ['2026-12-30'])

  // 同稿排除
  const sameDraftPair = resolveExperimentPair({
    experiment: { id: 'e1', sourceKey: 'detA', draftId: 'dA' },
    source: crossYearA,
    details: [crossYearA],
    drafts: [{ id: 'dA', title: '原稿' }],
  })
  assert.equal(sameDraftPair.next, null)

  // 多篇不同发表记录绑定同一草稿：判歧义，不擅自猜测
  const dupTarget = { ...crossYearB, key: 'detB2', articleKey: 'artB2', importedAt: '2027-02-11T00:00:00Z' }
  const ambiguous = resolveExperimentPair({
    experiment: { id: 'e2', sourceKey: 'detA', draftId: 'dB' },
    source: crossYearA,
    details: [crossYearA, crossYearB, dupTarget],
    drafts: [{ id: 'dA', title: '原稿' }, { id: 'dB', title: '新稿' }],
  })
  assert.equal(ambiguous.next, null)
  assert.equal(ambiguous.ambiguousTargets.length, 2)
})
