// 稿面侧栏「本篇带着什么」卡片的纯函数模型：从复盘视图里挑出和当前稿件有关的尝试、收藏参考、结论和同题材开头。
import { compareArticle } from './article-score.js'

export const CONTEXT_LESSON_LIMIT = 3
export const CONTEXT_SEED_PREFIX = '按复盘里记下的改法调整本篇：'

const list = value => (Array.isArray(value) ? value : [])
const text = value => (typeof value === 'string' ? value.trim() : '')
const dict = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {})
// compareArticle 对缺 daily、缺 importedAt 的明细会抛错，先过滤。
const comparable = item => Boolean(item) && typeof item === 'object' && Array.isArray(item.daily) && typeof item.importedAt === 'string'

export function buildDraftContext({ draftId, insights = null } = {}) {
  if (!draftId) return null
  const details = list(insights?.details)
  const experiments = list(insights?.experiments).filter(item => item && typeof item === 'object' && text(item.action))
  const savedLessons = dict(insights?.savedLessons)
  const draftRefs = dict(insights?.draftReferences)
  const primaryMap = dict(insights?.primaryAttemptByDraft)
  const primaryAttemptId = typeof primaryMap[draftId] === 'string' ? primaryMap[draftId] : null

  const pinnedReferences = []
  const hiddenLessonIds = new Set()
  for (const ref of Object.values(draftRefs)) {
    if (!ref || typeof ref !== 'object' || ref.draftId !== draftId) continue
    if (ref.state === 'hidden') {
      hiddenLessonIds.add(ref.lessonId)
      continue
    }
    if (ref.state !== 'pinned') continue
    const lesson = Object.hasOwn(savedLessons, ref.lessonId) ? savedLessons[ref.lessonId] : null
    if (!lesson || !text(lesson.text)) continue
    pinnedReferences.push({
      id: lesson.id,
      key: lesson.key ?? '',
      title: text(lesson.title),
      text: text(lesson.text),
      part: text(lesson.part) || '通用',
      quote: text(lesson.quote),
      revision: ref.revision ?? 0,
    })
  }

  const titleOf = key => text(details.find(item => item?.key === key)?.title)
  const pick = item => ({ id: item.id, action: text(item.action), sourceKey: item.sourceKey, sourceTitle: titleOf(item.sourceKey) || text(item.sourceTitle) })

  const rawAttempts = experiments.filter(item => item.draftId === draftId && !item.result && item.adoption !== 'skipped')
  const attemptRows = primaryAttemptId
    ? [...rawAttempts].sort((a, b) => Number(b.id === primaryAttemptId) - Number(a.id === primaryAttemptId))
    : rawAttempts
  const lessonRows = ['repeat', 'stop'].flatMap(result => experiments.filter(item => item.draftId !== draftId && item.result === result))
  const attempts = attemptRows.map(pick)
  const attemptMetaById = Object.fromEntries(attemptRows.map(item => [item.id, {
    adoption: item.adoption ?? 'pending',
    actual: text(item.actual),
    primaryMetric: item.primaryMetric ?? null,
    revision: item.revision ?? 0,
    isPrimary: item.id === primaryAttemptId || (!primaryAttemptId && item === attemptRows[0]),
  }]))
  const lessons = lessonRows.slice(0, CONTEXT_LESSON_LIMIT).map(item => ({ ...pick(item), result: item.result }))
  const pickableLessons = Object.values(savedLessons)
    .filter(item => item && typeof item === 'object' && text(item.text) && !hiddenLessonIds.has(item.id))
    .map(item => ({
      id: item.id,
      key: item.key ?? '',
      title: text(item.title),
      text: text(item.text),
      part: text(item.part) || '通用',
      quote: text(item.quote),
      pinned: pinnedReferences.some(ref => ref.id === item.id),
    }))

  if (!attempts.length && !lessons.length && !pinnedReferences.length) return null

  return {
    attempts,
    attemptMetaById,
    primaryAttemptId: primaryAttemptId ?? attempts[0]?.id ?? null,
    pinnedReferences,
    pickableLessons,
    lessons,
    opening: findOpening(attemptRows, details, draftId),
  }
}

function findOpening(attemptRows, details, draftId) {
  const pool = details.filter(comparable)
  for (const row of attemptRows) {
    const source = pool.find(item => item.key === row.sourceKey)
    if (!source?.topic) continue
    const { current, peers } = compareArticle(source, pool, 7)
    const candidates = [...(current ? [{ item: source, score: current }] : []), ...peers]
      .filter(({ item }) => item.draftId !== draftId && text(item.draftContext?.opening))
    let best = null
    for (const candidate of candidates) if (!best || candidate.score.reads > best.score.reads) best = candidate
    if (best) return { topic: source.topic, title: best.item.title, reads: best.score.reads, text: text(best.item.draftContext.opening) }
  }
  return null
}
