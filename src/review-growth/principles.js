// 个人写作准则纯模型：按题材匹配、暂停/待复核过滤与按稿隐藏键（零 Node 依赖，前后端共用）。

export function dismissalKey(draftId, principleId) {
  if (![draftId, principleId].every(x => typeof x === 'string' && x.trim())) {
    throw new TypeError('缺少稿件或准则标识')
  }
  return JSON.stringify([draftId.trim(), principleId.trim()])
}

export function normalizePrincipleInput({ name, scope, action, exception = '', evidenceIds = [] } = {}) {
  const cleanName = typeof name === 'string' ? name.trim() : ''
  const cleanScope = typeof scope === 'string' ? scope.normalize('NFKC').trim().replace(/\s+/g, ' ') : ''
  const cleanAction = typeof action === 'string' ? action.trim() : ''
  const cleanException = typeof exception === 'string' ? exception.trim() : ''
  if (!cleanName || cleanName.length > 60) throw new TypeError('请填写 60 字以内的准则名称')
  if (!cleanScope || cleanScope.length > 40) throw new TypeError('请指定 40 字以内的适用题材场景')
  if (!cleanAction || cleanAction.length > 300) throw new TypeError('请填写 300 字以内的具体做法')
  if (cleanException.length > 300) throw new TypeError('例外说明不能超过 300 字')
  const cleanEvidenceIds = Array.isArray(evidenceIds)
    ? [...new Set(evidenceIds.map(id => (typeof id === 'string' ? id.trim() : '')).filter(Boolean))].slice(0, 30)
    : []
  return {
    name: cleanName,
    scope: cleanScope,
    action: cleanAction,
    exception: cleanException,
    evidenceIds: cleanEvidenceIds,
  }
}

export function activePrinciples(items, scope, hidden = new Set()) {
  const blocked = hidden instanceof Set ? hidden : new Set(hidden ?? [])
  const cleanScope = typeof scope === 'string' ? scope.normalize('NFKC').trim().replace(/\s+/g, ' ') : ''
  if (!cleanScope) return []
  return (Array.isArray(items) ? items : []).filter(
    p => p && p.enabled === true && p.scope === cleanScope && !p.needsReview && !blocked.has(p.id),
  )
}
