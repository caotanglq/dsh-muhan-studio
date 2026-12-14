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

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

function isValidIsoDay(day) {
  if (typeof day !== 'string' || !ISO_DAY.test(day)) return false
  const ms = Date.parse(`${day}T00:00:00Z`)
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day
}

export function defaultEvidenceWindow(publishedDates, days = 90) {
  const valid = (Array.isArray(publishedDates) ? publishedDates : [])
    .filter(isValidIsoDay)
    .sort()
  if (!valid.length) return null
  const to = valid.at(-1)
  const end = new Date(`${to}T00:00:00Z`)
  end.setUTCDate(end.getUTCDate() - (Math.max(1, days) - 1))
  return { from: end.toISOString().slice(0, 10), to, days }
}

export function methodCounts(rows) {
  const byTarget = new Map()
  for (const x of Array.isArray(rows) ? rows : []) {
    if (x && x.targetKey && x.adoption === 'used' && !x.conflict && !byTarget.has(x.targetKey)) {
      byTarget.set(x.targetKey, x)
    }
  }
  const items = [...byTarget.values()]
  const repeat = items.filter(x => x.result === 'repeat').length
  return {
    used: items.length,
    repeat,
    measured: items.filter(x => x.basis === 'data').length,
    invite: items.length >= 3 && repeat >= 2,
  }
}

export function evidenceSides(rows) {
  const list = Array.isArray(rows) ? rows : []
  const ids = side => list.filter(x => x?.side === side).map(x => x.id)
  return { support: ids('support'), exception: ids('exception') }
}

function inDateRange(day, range) {
  if (!range || !range.from || !range.to) return true
  if (!isValidIsoDay(day)) return false
  return day >= range.from && day <= range.to
}

/**
 * 主动尝试路径：按 methodId 分组，以已确认匹配的独立发表稿（targetKey）去重统计，
 * 左连接当前生效判断（未判断也计入 used；分叉未确认剔除）。
 */
export function summarizeMethodEvidence({
  experiments = [],
  reviewDecisions = {},
  articles = [],
  details = [],
  drafts = [],
  range = null,
  topic = '',
} = {}) {
  const cleanTopic = String(topic ?? '').trim()
  const articleByDraftId = new Map()
  const articleByKey = new Map()
  for (const row of Array.isArray(articles) ? articles : []) {
    if (!row?.key) continue
    articleByKey.set(row.key, row)
    if (row.matched && row.articleId && !articleByDraftId.has(row.articleId)) {
      articleByDraftId.set(row.articleId, row)
    }
  }
  const detailByArticleKey = new Map()
  for (const d of Array.isArray(details) ? details : []) {
    if (d?.articleKey) detailByArticleKey.set(d.articleKey, d)
  }
  const draftById = new Map((Array.isArray(drafts) ? drafts : []).map(d => [d?.id, d]))
  const decisions = reviewDecisions && typeof reviewDecisions === 'object' ? reviewDecisions : {}

  const allPublishedDates = [
    ...[...articleByKey.values()].map(a => a.publishedAt),
    ...[...detailByArticleKey.values()].map(d => d.publishedAt),
  ]
  const window = range?.from && range?.to ? range : defaultEvidenceWindow(allPublishedDates, 90)

  const byMethod = new Map()
  for (const exp of Array.isArray(experiments) ? experiments : []) {
    if (!exp || typeof exp !== 'object' || exp.adoption !== 'used' || !exp.draftId) continue
    // 只有已确认匹配的发表稿才能当 targetKey
    const matchedRow = articleByDraftId.get(exp.draftId) ?? null
    const matchedDetail = matchedRow ? detailByArticleKey.get(matchedRow.key) ?? null
      : (Array.isArray(details) ? details.find(d => d?.draftId === exp.draftId && d?.articleKey) ?? null : null)
    const targetKey = matchedRow?.key ?? matchedDetail?.articleKey ?? null
    if (!targetKey) continue
    const publishedAt = matchedRow?.publishedAt ?? matchedDetail?.publishedAt ?? null
    if (!inDateRange(publishedAt, window)) continue
    const rowTopic = String(matchedDetail?.topic || draftById.get(exp.draftId)?.reviewTopic || '').trim()
    if (cleanTopic && rowTopic !== cleanTopic) continue

    const activeDec = exp.activeDecisionId && Object.hasOwn(decisions, exp.activeDecisionId)
      ? decisions[exp.activeDecisionId]
      : null
    const methodId = exp.methodId || exp.id
    if (!byMethod.has(methodId)) {
      byMethod.set(methodId, {
        methodId,
        action: exp.action || '',
        part: exp.part || '',
        records: [],
      })
    }
    byMethod.get(methodId).records.push({
      experimentId: exp.id,
      targetKey,
      targetTitle: matchedRow?.title ?? matchedDetail?.title ?? draftById.get(exp.draftId)?.title ?? '',
      publishedAt,
      topic: rowTopic,
      action: exp.action || '',
      actual: exp.actual || exp.action || '',
      adoption: exp.adoption,
      result: exp.result ?? null,
      basis: activeDec?.basis ?? (exp.result ? 'self' : null),
      reason: activeDec?.reason ?? '',
      conflict: Boolean(exp.decisionConflict),
      revision: exp.revision ?? 0,
    })
  }

  const methods = []
  for (const group of byMethod.values()) {
    // 同一发表稿多次记录只取当前最新 revision 的一条，不重复计数
    const sorted = [...group.records].sort((a, b) => (b.revision - a.revision) || String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')))
    const deduped = []
    const seenTarget = new Set()
    let excludedConflict = 0
    for (const rec of sorted) {
      if (rec.conflict) {
        excludedConflict += 1
        continue
      }
      if (seenTarget.has(rec.targetKey)) continue
      seenTarget.add(rec.targetKey)
      deduped.push(rec)
    }
    const counts = methodCounts(deduped)
    const selfCount = deduped.filter(r => r.result && r.basis === 'self').length
    const stopRecords = deduped.filter(r => r.result === 'stop')
    methods.push({
      methodId: group.methodId,
      action: group.action,
      part: group.part,
      counts,
      selfCount,
      stopCount: stopRecords.length,
      stopRecords,
      excludedConflict,
      records: deduped,
    })
  }
  methods.sort((a, b) => Number(b.counts.invite) - Number(a.counts.invite) || b.counts.used - a.counts.used || b.counts.repeat - a.counts.repeat)
  return { window, topic: cleanTopic, methods }
}

/**
 * 批注路径：按作者确认的标签（label）与环节（part）独立统计，支持文章 ≥ 3 篇才标「反复出现」。
 * 缺批注不算反例，仅显式 side === 'exception' 计入例外。
 */
export function summarizeNoteEvidence({ reviewEvidence = {}, range = null, topic = '' } = {}) {
  const cleanTopic = String(topic ?? '').trim()
  const items = Object.values(reviewEvidence && typeof reviewEvidence === 'object' ? reviewEvidence : {})
    .filter(ev => ev && typeof ev === 'object' && ev.id && ev.articleKey)
  const window = range?.from && range?.to ? range : defaultEvidenceWindow(items.map(ev => ev.publishedAt), 90)

  const groups = new Map()
  for (const ev of items) {
    const label = String(ev.label ?? '').trim()
    if (!label) continue
    if (!inDateRange(ev.publishedAt, window)) continue
    const evTopic = String(ev.topic ?? '').trim()
    if (cleanTopic && evTopic !== cleanTopic) continue
    const key = JSON.stringify([label, ev.part ?? ''])
    if (!groups.has(key)) {
      groups.set(key, { id: key, label, part: ev.part ?? '', supportMap: new Map(), exceptionMap: new Map() })
    }
    const g = groups.get(key)
    if (ev.side === 'exception') {
      if (!g.exceptionMap.has(ev.articleKey)) g.exceptionMap.set(ev.articleKey, ev)
    } else {
      if (!g.supportMap.has(ev.articleKey)) g.supportMap.set(ev.articleKey, ev)
    }
  }
  const patterns = [...groups.values()].map(g => {
    const support = [...g.supportMap.values()]
    const exception = [...g.exceptionMap.values()]
    return {
      id: g.id,
      label: g.label,
      part: g.part,
      support,
      exception,
      supportCount: support.length,
      exceptionCount: exception.length,
      recurring: support.length >= 3,
    }
  }).sort((a, b) => Number(b.recurring) - Number(a.recurring) || b.supportCount - a.supportCount)
  return { window, topic: cleanTopic, patterns }
}
