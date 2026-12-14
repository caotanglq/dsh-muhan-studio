import { test } from 'node:test'
import assert from 'node:assert/strict'

test('G13 生成本机跨篇候选与保留证据', async () => {
  const { uniqueEvidence, selectArticleReport } = await import('../src/review-growth/evidence.js')
  const a = { articleKey: 'a', part: '开头', decision: '优化', createdAt: '2026-12-01' }
  assert.equal(uniqueEvidence([a, a, { ...a, articleKey: 'b', decision: '核对' }]).length, 1)
  assert.equal(uniqueEvidence([{ ...a, dataStale: true }]).length, 1)
  assert.equal(uniqueEvidence([{ ...a, textStale: true }]).length, 0)
  // 同一篇文章不同环节（正文、标题）可各留一条
  assert.equal(uniqueEvidence([a, { ...a, part: '标题' }]).length, 2)

  // selectArticleReport：指定版本优先，否则最新；跳过 data 模式和 textStale
  const r1 = { version: 'v1', mode: 'draft', textStale: false, createdAt: '2026-12-01T00:00:00Z', review: { notes: [{ part: '开头' }] } }
  const r2 = { version: 'v2', mode: 'draft', textStale: false, createdAt: '2026-12-05T00:00:00Z', review: { notes: [{ part: '开头' }] } }
  const rBad = { version: 'v3', mode: 'draft', textStale: true, createdAt: '2026-12-09T00:00:00Z', review: { notes: [{ part: '开头' }] } }
  assert.equal(selectArticleReport([r1, r2, rBad]).version, 'v2')
  assert.equal(selectArticleReport([r1, r2, rBad], 'v1').version, 'v1')
  assert.equal(selectArticleReport([rBad, { version: 'd', mode: 'data', review: { notes: [] } }]), null)
})

test('G14 按独立发表稿计算写法证据与 90 天默认窗口边界', async () => {
  const { methodCounts, defaultEvidenceWindow, summarizeMethodEvidence, summarizeNoteEvidence, evidenceSides } = await import('../src/review-growth/evidence.js')
  const x = { targetKey: 'a', adoption: 'used', result: 'repeat', basis: 'self' }
  const c = methodCounts([x, x, { ...x, targetKey: 'b' }, { ...x, targetKey: 'c', result: 'stop' }])
  assert.deepEqual(c, { used: 3, repeat: 2, measured: 0, invite: true })

  // 边界：2 篇或仅 1 次再试均不触发邀请
  assert.equal(methodCounts([x, { ...x, targetKey: 'b' }]).invite, false)
  assert.equal(methodCounts([x, { ...x, targetKey: 'b', result: 'observe' }, { ...x, targetKey: 'c', result: 'stop' }]).invite, false)

  // 90 个自然日含首尾：2026-12-31 往前 89 天 = 2026-10-03
  assert.deepEqual(defaultEvidenceWindow(['2026-09-01', '2026-12-31']), { from: '2026-10-03', to: '2026-12-31', days: 90 })

  // 同一原稿对应 3 篇独立新稿 -> used=3, invite=true；同一新稿重复用 3 次 -> used=1, invite=false；冲突分叉剔除；午夜边界日期精确纳入
  const articles = [
    { key: 'k1', title: '新稿1', publishedAt: '2026-10-03', matched: true, articleId: 'd1' }, // 正好第 90 天边界（含）
    { key: 'k2', title: '新稿2', publishedAt: '2026-11-15', matched: true, articleId: 'd2' },
    { key: 'k3', title: '新稿3', publishedAt: '2026-12-31', matched: true, articleId: 'd3' },
    { key: 'k_old', title: '超期稿', publishedAt: '2026-10-02', matched: true, articleId: 'd_old' }, // 91 天前（不含）
  ]
  const details = [
    { key: 'det1', articleKey: 'k1', draftId: 'd1', topic: '工具', publishedAt: '2026-10-03' },
    { key: 'det2', articleKey: 'k2', draftId: 'd2', topic: '工具', publishedAt: '2026-11-15' },
    { key: 'det3', articleKey: 'k3', draftId: 'd3', topic: '', publishedAt: '2026-12-31' },
  ]
  const experiments = [
    { id: 'e1', methodId: 'm1', action: '先放实测图', draftId: 'd1', adoption: 'used', result: 'repeat', activeDecisionId: 'dec1', revision: 2 },
    { id: 'e2', methodId: 'm1', action: '先放实测图', draftId: 'd2', adoption: 'used', result: 'repeat', activeDecisionId: 'dec2', revision: 2 },
    { id: 'e3', methodId: 'm1', action: '先放实测图', draftId: 'd3', adoption: 'used', result: null, revision: 1 }, // 未判断也计入 used
    { id: 'e_old', methodId: 'm1', action: '先放实测图', draftId: 'd_old', adoption: 'used', result: 'stop', revision: 2 }, // 超 90 天排除
    // 同一新稿 d1 上对 m2 做了三次尝试 -> 仅算 1 篇
    { id: 'm2_1', methodId: 'm2', action: '短标题', draftId: 'd1', adoption: 'used', result: 'repeat', revision: 1 },
    { id: 'm2_2', methodId: 'm2', action: '短标题', draftId: 'd1', adoption: 'used', result: 'repeat', revision: 2 },
    { id: 'm2_3', methodId: 'm2', action: '短标题', draftId: 'd1', adoption: 'used', result: 'repeat', revision: 3 },
  ]
  const reviewDecisions = {
    dec1: { id: 'dec1', experimentId: 'e1', basis: 'data', result: 'repeat' },
    dec2: { id: 'dec2', experimentId: 'e2', basis: 'self', result: 'repeat' },
  }
  const summary = summarizeMethodEvidence({ experiments, reviewDecisions, articles, details })
  assert.equal(summary.window.from, '2026-10-03')
  assert.equal(summary.window.to, '2026-12-31')
  const m1 = summary.methods.find(m => m.methodId === 'm1')
  assert.deepEqual(m1.counts, { used: 3, repeat: 2, measured: 1, invite: true })
  assert.equal(m1.selfCount, 1)
  const m2 = summary.methods.find(m => m.methodId === 'm2')
  assert.equal(m2.counts.used, 1)
  assert.equal(m2.counts.invite, false)

  // 同题材过滤：题材未知（d3）不混入「工具」
  const toolOnly = summarizeMethodEvidence({ experiments, reviewDecisions, articles, details, topic: '工具' })
  assert.equal(toolOnly.methods.find(m => m.methodId === 'm1').counts.used, 2)

  // 批注路径：支持独立文章 ≥ 3 才标 recurring；反例单列；G15 evidenceSides
  const noteSum = summarizeNoteEvidence({
    reviewEvidence: {
      ev1: { id: 'ev1', articleKey: 'k1', part: '开头', label: '背景过长', side: 'support', publishedAt: '2026-11-01' },
      ev2: { id: 'ev2', articleKey: 'k2', part: '开头', label: '背景过长', side: 'support', publishedAt: '2026-11-10' },
      ev3: { id: 'ev3', articleKey: 'k3', part: '开头', label: '背景过长', side: 'support', publishedAt: '2026-11-20' },
      ev4: { id: 'ev4', articleKey: 'k4', part: '开头', label: '背景过长', side: 'exception', publishedAt: '2026-11-25' },
    },
  })
  assert.equal(noteSum.patterns[0].recurring, true)
  assert.equal(noteSum.patterns[0].supportCount, 3)
  assert.equal(noteSum.patterns[0].exceptionCount, 1)
  assert.deepEqual(evidenceSides([{ id: 'a', side: 'support' }, { id: 'b', side: 'exception' }, { id: 'c' }]), { support: ['a'], exception: ['b'] })
})
