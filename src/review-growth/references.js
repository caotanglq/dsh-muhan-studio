// 稿件与收藏经验的轻量引用：纯函数，零 Node 依赖，前后端共用。

export const REFERENCE_STATES = ['pinned', 'hidden', 'removed']

export function referenceKey(draftId, lessonId) {
  if (![draftId, lessonId].every(x => typeof x === 'string' && x.trim())) {
    throw new TypeError('缺少稿件或收藏')
  }
  return JSON.stringify([draftId, lessonId])
}
