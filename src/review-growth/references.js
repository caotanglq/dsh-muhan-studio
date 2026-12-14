// 稿件与收藏经验的轻量引用：纯函数，零 Node 依赖，前后端共用。

export const REFERENCE_STATES = ['pinned', 'hidden', 'removed']

export function referenceKey(draftId, lessonId) {
  if (![draftId, lessonId].every(x => typeof x === 'string' && x.trim())) {
    throw new TypeError('缺少稿件或收藏')
  }
  return JSON.stringify([draftId, lessonId])
}

export function targetDrafts(rows, sourceId = null) {
  return (Array.isArray(rows) ? rows : [])
    .filter(d => d?.id && d.id !== sourceId && !d.publishedAt && !d.archived && !d.matchedKey)
    .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')) || a.id.localeCompare(b.id))
}

export function normalizeReviewTopic(value) {
  return String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').slice(0, 40)
}

export function seedText(current, incoming, choice) {
  if (choice !== 'append') return current
  return current ? `${current}\n\n${incoming}` : incoming
}

export function composeReviewSeed({ action = '', quote = '', includeQuote = true, prefix = '按复盘里记下的改法调整本篇：' } = {}) {
  const cleanAction = String(action ?? '').trim()
  const cleanQuote = includeQuote ? String(quote ?? '').trim() : ''
  const head = cleanAction ? `${prefix}${cleanAction}` : ''
  if (!cleanQuote) return head
  const refLine = `参考写法原句：「${cleanQuote}」（仅参考表达方式，沿用本篇真实事实和口吻，不得搬用原句里的数字或案例）`
  return head ? `${head}\n${refLine}` : refLine
}
