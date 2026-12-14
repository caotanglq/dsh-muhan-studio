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
