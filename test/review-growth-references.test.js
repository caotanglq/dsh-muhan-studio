import { test } from 'node:test'
import assert from 'node:assert/strict'

test('G1 收藏与稿件引用分离', async () => {
  const { referenceKey } = await import('../src/review-growth/references.js')
  assert.notEqual(referenceKey('a:b', 'c'), referenceKey('a', 'b:c'))
  assert.throws(() => referenceKey('', 'l'))
})

test('G3 选下一篇，保护原稿关联', async () => {
  const { targetDrafts } = await import('../src/review-growth/references.js')
  const rows = [
    { id: 'a' },
    { id: 'b', publishedAt: '2026-12-01' },
    { id: 'c', archived: true },
    { id: 'e', matchedKey: '2026-12-01|已发' },
    { id: 'd', updatedAt: '2026-12-10' },
  ]
  assert.deepEqual(targetDrafts(rows, 'a').map(x => x.id), ['d'])
})

test('G3b 目标选稿器过滤已发/已绑定/原稿并按最近编辑排序，标记已带入', async () => {
  const { rankTargetDrafts } = await import('../client/draft-picker-model.js')
  const drafts = [
    { id: 'src', title: '原稿', updatedAt: '2026-12-12' },
    { id: 'bound', title: '已绑定旧文', matchedKey: 'k1', updatedAt: '2026-12-13' },
    { id: 'old_new', title: '较早新稿', excerpt: '讲工具实测', updatedAt: '2026-12-10' },
    { id: 'recent_new', title: '最新新稿', excerpt: '讲复盘方法', updatedAt: '2026-12-14' },
  ]
  const res = rankTargetDrafts(drafts, { sourceId: 'src', pinnedDraftIds: ['old_new'] })
  assert.deepEqual(res.recommended, [])
  assert.deepEqual(res.all.map(x => x.id), ['recent_new', 'old_new'])
  assert.equal(res.all[1].isCurrent, true)
  assert.equal(res.all[1].reason, '已带入本篇')
  const searched = rankTargetDrafts(drafts, { sourceId: 'src', query: '实测' })
  assert.deepEqual(searched.all.map(x => x.id), ['old_new'])
})

test('G5 稿面原句与安全带入对话', async () => {
  const { seedText, composeReviewSeed, normalizeReviewTopic } = await import('../src/review-growth/references.js')
  assert.equal(seedText('未发草稿', '试试看', 'cancel'), '未发草稿')
  assert.equal(seedText('原文  ', '试试看', 'append'), '原文  \n\n试试看')
  const withQuote = composeReviewSeed({ action: '讲效果紧跟实测数字', quote: '216 条消息', includeQuote: true })
  assert.match(withQuote, /讲效果紧跟实测数字/)
  assert.match(withQuote, /216 条消息/)
  assert.match(withQuote, /不得搬/)
  const withoutQuote = composeReviewSeed({ action: '讲效果紧跟实测数字', quote: '216 条消息', includeQuote: false })
  assert.doesNotMatch(withoutQuote, /216 条消息/)
  assert.equal(normalizeReviewTopic('  工具   实测  '), '工具 实测')
})
