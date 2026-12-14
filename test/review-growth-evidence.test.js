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
