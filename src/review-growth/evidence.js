// 跨篇写作证据筛选、去重与分组统计（零 Node 依赖，前后端共用）。

export const VALID_NOTE_DECISIONS = ['保留', '优化', '重写']
export const EVIDENCE_SIDES = ['support', 'exception']
export const MAX_EXCERPT_LENGTH = 200

export function uniqueEvidence(rows) {
  const seen = new Map()
  const list = Array.isArray(rows) ? rows : []
  for (const row of [...list].sort((a, b) => String(b?.createdAt ?? '').localeCompare(String(a?.createdAt ?? '')))) {
    if (!row || !row.articleKey || row.textStale || !VALID_NOTE_DECISIONS.includes(row.decision)) continue
    const id = JSON.stringify([row.articleKey, row.part ?? ''])
    if (!seen.has(id)) seen.set(id, row)
  }
  return [...seen.values()]
}

/**
 * 同一篇文章只取一份有效文本复盘报告（作者指定版本优先，默认最新），不混拼多版本批注。
 */
export function selectArticleReport(reports, preferredVersion = null) {
  const valid = (Array.isArray(reports) ? reports : [])
    .filter(r => r && r.mode !== 'data' && !r.textStale && Array.isArray(r.review?.notes) && r.review.notes.length > 0)
  if (!valid.length) return null
  if (preferredVersion) {
    const exact = valid.find(r => r.version === preferredVersion)
    if (exact) return exact
  }
  return [...valid].sort((a, b) => String(b.createdAt ?? b.review?.createdAt ?? '').localeCompare(String(a.createdAt ?? a.review?.createdAt ?? '')))[0]
}
