// 复盘 → 整体规律 → 「我的写法」：跨篇手选证据、例外反例、主动尝试统计（零模型依赖可独立运行）。
import React from 'react'
import { summarizeMethodEvidence, summarizeNoteEvidence } from '../src/review-growth/evidence.js'
import { fetchGrowthCandidates, mutateGrowth } from './state.js'

const WINDOW_MODES = [['90', '近 90 天'], ['custom', '自定义'], ['all', '全部']]

export function ReviewMethods({ insights, pending, onOpenArticle = null }) {
  const [windowMode, setWindowMode] = React.useState('90')
  const [customFrom, setCustomFrom] = React.useState('')
  const [customTo, setCustomTo] = React.useState('')
  const [topicFilter, setTopicFilter] = React.useState('')
  const [expanded, setExpanded] = React.useState(false)
  const [workbenchOpen, setWorkbenchOpen] = React.useState(false)
  const [candData, setCandData] = React.useState(null)
  const [loadingCands, setLoadingCands] = React.useState(false)
  const [selectedArticles, setSelectedArticles] = React.useState(() => new Set())
  const [draftLabel, setDraftLabel] = React.useState('')
  const [draftSide, setDraftSide] = React.useState('support')
  const [excerptEdits, setExcerptEdits] = React.useState({})
  const [editingEvId, setEditingEvId] = React.useState(null)
  const [editEvLabel, setEditEvLabel] = React.useState('')
  const [editEvSide, setEditEvSide] = React.useState('support')
  const [priFormOpen, setPriFormOpen] = React.useState(false)
  const [priEditing, setPriEditing] = React.useState(null)
  const [priName, setPriName] = React.useState('')
  const [priScope, setPriScope] = React.useState('')
  const [priAction, setPriAction] = React.useState('')
  const [priException, setPriException] = React.useState('')
  const [priEvidenceIds, setPriEvidenceIds] = React.useState([])
  const reqSeqRef = React.useRef(0)

  const reviewEvidence = insights?.reviewEvidence ?? {}
  const principlesList = React.useMemo(
    () => Object.values(insights?.writingPrinciples ?? {}).filter(p => p && p.id)
      .sort((a, b) => Number(Boolean(b.enabled)) - Number(Boolean(a.enabled)) || String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? ''))),
    [insights?.writingPrinciples],
  )
  const openPrincipleDraft = ({ id = null, revision = undefined, name = '', scope = '', action = '', exception = '', evidenceIds = [] } = {}) => {
    setPriEditing(id ? { id, revision } : null)
    setPriName(name)
    setPriScope(scope)
    setPriAction(action)
    setPriException(exception)
    setPriEvidenceIds(evidenceIds)
    setPriFormOpen(true)
  }
  const submitPrinciple = async event => {
    event.preventDefault()
    const ok = await mutateGrowth('principle.save', {
      ...(priEditing ? { id: priEditing.id, expectedRevision: priEditing.revision } : {}),
      name: priName,
      scope: priScope,
      action: priAction,
      exception: priException,
      evidenceIds: priEvidenceIds,
    })
    if (ok) {
      setPriFormOpen(false)
      setPriEditing(null)
      setPriName('')
      setPriScope('')
      setPriAction('')
      setPriException('')
      setPriEvidenceIds([])
    }
  }
  const onInvitePrinciple = seed => openPrincipleDraft(seed)
  const existingLabels = React.useMemo(
    () => [...new Set(Object.values(reviewEvidence).map(e => String(e?.label ?? '').trim()).filter(Boolean))],
    [reviewEvidence],
  )
  const customRangeInvalid = Boolean(windowMode === 'custom' && customFrom && customTo && customFrom > customTo)
  const customRangePending = Boolean(windowMode === 'custom' && (!customFrom || !customTo || customFrom > customTo))
  const rangeOverride = React.useMemo(() => {
    if (windowMode === 'all') return { from: '0000-01-01', to: '9999-12-31' }
    if (windowMode === 'custom' && customFrom && customTo && customFrom <= customTo) {
      return { from: customFrom, to: customTo }
    }
    return null
  }, [windowMode, customFrom, customTo])

  const methodSum = React.useMemo(
    () => (customRangePending
      ? { window: null, topic: topicFilter, methods: [], ambiguousDrafts: [] }
      : summarizeMethodEvidence({
        experiments: insights?.experiments ?? [],
        reviewDecisions: insights?.reviewDecisions ?? {},
        articles: insights?.articles ?? [],
        details: insights?.details ?? [],
        drafts: insights?.drafts ?? [],
        range: rangeOverride,
        topic: topicFilter,
      })),
    [insights, customRangePending, rangeOverride, topicFilter],
  )
  const noteSum = React.useMemo(
    () => (customRangePending
      ? { window: null, topic: topicFilter, patterns: [] }
      : summarizeNoteEvidence({
        reviewEvidence,
        range: rangeOverride,
        topic: topicFilter,
      })),
    [reviewEvidence, customRangePending, rangeOverride, topicFilter],
  )

  const invalidatePendingFetch = React.useCallback(() => {
    reqSeqRef.current += 1
    setLoadingCands(false)
  }, [])

  const loadCandidates = React.useCallback(async () => {
    const seq = ++reqSeqRef.current
    setLoadingCands(true)
    try {
      const res = await fetchGrowthCandidates()
      if (seq !== reqSeqRef.current) return
      if (res) setCandData(res)
    } finally {
      if (seq === reqSeqRef.current) setLoadingCands(false)
    }
  }, [])

  React.useEffect(() => {
    if (workbenchOpen) void loadCandidates()
    else invalidatePendingFetch()
  }, [workbenchOpen, loadCandidates, invalidatePendingFetch])

  const openWorkbench = () => setWorkbenchOpen(v => !v)
  const toggleArticleSelect = key => setSelectedArticles(prev => {
    const next = new Set(prev)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  const activeWindow = noteSum.window || methodSum.window
  const windowLabel = windowMode === 'all'
    ? '全部已发表文章'
    : windowMode === 'custom'
      ? (rangeOverride ? `${rangeOverride.from} 至 ${rangeOverride.to}（自定义范围）` : '请选择有效的起止日期')
      : (activeWindow ? `${activeWindow.from} 至 ${activeWindow.to}（近 90 天）` : '暂无有效发表日期')

  const topRecurring = noteSum.patterns.find(p => p.recurring) ?? null
  const topInvited = methodSum.methods.find(m => m.counts.invite) ?? null
  const allExceptions = noteSum.patterns.flatMap(p => p.exception.map(ev => ({ ...ev, groupLabel: p.label })))

  // 按文章归组本机候选（四步：选文 -> 确认短句 -> 手动归组 -> 核对例外）
  const candArticles = React.useMemo(() => {
    if (customRangePending) return []
    const map = new Map()
    for (const c of candData?.candidates ?? []) {
      if (topicFilter && String(c.topic ?? '').trim() !== topicFilter) continue
      if (windowMode !== 'all' && activeWindow && c.publishedAt && (c.publishedAt < activeWindow.from || c.publishedAt > activeWindow.to)) continue
      if (!map.has(c.articleKey)) {
        map.set(c.articleKey, {
          articleKey: c.articleKey,
          title: c.title,
          publishedAt: c.publishedAt,
          topic: c.topic,
          sourceType: c.sourceType,
          notes: [],
        })
      }
      map.get(c.articleKey).notes.push(c)
    }
    return [...map.values()].sort((a, b) => String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')))
  }, [candData, customRangePending, topicFilter, windowMode, activeWindow])

  const visibleNotes = React.useMemo(
    () => candArticles.filter(a => selectedArticles.has(a.articleKey)).flatMap(a => a.notes),
    [candArticles, selectedArticles],
  )

  const keepNote = async note => {
    const cleanLabel = draftLabel.trim()
    if (!cleanLabel) return
    const key = `${note.articleKey}:${note.noteIndex}`
    const excerpt = excerptEdits[key] !== undefined ? excerptEdits[key] : (note.quote.length > 200 ? note.quote.slice(0, 200) : undefined)
    const ok = await mutateGrowth('evidence.keep', {
      articleKey: note.articleKey,
      version: note.reportVersion,
      noteIndex: note.noteIndex,
      label: cleanLabel,
      side: draftSide,
      ...(excerpt !== undefined ? { excerpt } : {}),
    })
    if (ok) void loadCandidates()
  }

  const saveEvidenceEdit = async ev => {
    const ok = await mutateGrowth('evidence.update', {
      id: ev.id,
      label: editEvLabel,
      side: editEvSide,
      expectedRevision: ev.revision ?? 0,
    })
    if (ok) setEditingEvId(null)
  }

  const counts = candData?.counts ?? null
  const excludedParts = counts ? [
    counts.dataOnly ? `仅数据报告 ${counts.dataOnly} 份` : '',
    counts.textStale ? `正文已改失效 ${counts.textStale} 份` : '',
    counts.checkOnly ? `核对项 ${counts.checkOnly} 条` : '',
  ].filter(Boolean) : []

  const topicOptions = insights?.topicOptions ?? []

  return (
    <div className="ws-methods-panel" aria-label="我的写法">
      <div className="ws-methods-head">
        <div>
          <h3 className="ws-review-sub">我的写法</h3>
          <p className="ws-muted ws-small">统计范围：{windowLabel}{topicFilter ? ` · 题材：${topicFilter}` : ''}（独立于复盘页顶部筛选）</p>
        </div>
        <div className="ws-methods-toolbar">
          <div className="ws-tabs" role="group" aria-label="我的写法统计范围">
            {WINDOW_MODES.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={windowMode === id ? 'is-on' : ''}
                aria-pressed={windowMode === id}
                onClick={() => {
                  invalidatePendingFetch()
                  if (id === 'custom' && !customFrom && !customTo && activeWindow) {
                    setCustomFrom(activeWindow.from)
                    setCustomTo(activeWindow.to)
                  }
                  setWindowMode(id)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {windowMode === 'custom' ? (
            <div className="ws-methods-custom-range" role="group" aria-label="自定义起止日期">
              <input
                type="date"
                aria-label="开始日期"
                value={customFrom}
                onChange={e => { invalidatePendingFetch(); setCustomFrom(e.target.value) }}
              />
              <span className="ws-muted ws-small">至</span>
              <input
                type="date"
                aria-label="结束日期"
                value={customTo}
                onChange={e => { invalidatePendingFetch(); setCustomTo(e.target.value) }}
              />
            </div>
          ) : null}
          {topicOptions.length ? (
            <select
              aria-label="按题材筛选写法证据"
              value={topicFilter}
              onChange={e => {
                invalidatePendingFetch()
                setTopicFilter(e.target.value)
              }}
            >
              <option value="">全部题材</option>
              {topicOptions.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          ) : null}
          <button type="button" className="ws-review-btn" aria-expanded={workbenchOpen} onClick={openWorkbench}>
            {workbenchOpen ? '收起回看多篇' : '回看多篇'}
          </button>
        </div>
      </div>
      {customRangeInvalid ? (
        <p className="ws-muted ws-small" role="alert">开始日期不能晚于结束日期，请重新选择自定义范围（当前已暂停统计）。</p>
      ) : customRangePending ? (
        <p className="ws-muted ws-small" role="status">请选择完整的起止日期后再查看该范围的统计与候选。</p>
      ) : null}
      {methodSum.ambiguousDrafts?.length ? (
        <p className="ws-muted ws-small" role="status">
          另有 {methodSum.ambiguousDrafts.length} 篇草稿同时关联到多篇发表记录，已暂不计入统计，请在「单篇明细」中确认唯一关联。
        </p>
      ) : null}

      {/* 首屏只突出一条最值得复查的观察；证据不足时只给平静的手选入口 */}
      {topRecurring ? (
        <div className="ws-methods-hero">
          <span className="ws-ctx-part">反复出现</span>
          <p><strong>{topRecurring.part ? `${topRecurring.part} · ` : ''}{topRecurring.label}</strong></p>
          <p className="ws-muted ws-small">
            在你已整理的样本里，有 {topRecurring.supportCount} 篇独立文章支持这条观察
            {topRecurring.exceptionCount ? `，另有 ${topRecurring.exceptionCount} 篇标为例外` : ''}。
            {excludedParts.length ? `已排除：${excludedParts.join('、')}。` : ''}
          </p>
          <div className="ws-review-diag-actions">
            <button type="button" className="ws-link" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
              {expanded ? '收起原句与例外' : '展开看原句与例外'}
            </button>
            {onInvitePrinciple ? (
              <button
                type="button"
                className="ws-link"
                onClick={() => onInvitePrinciple({
                  name: topRecurring.label,
                  action: topRecurring.label,
                  scope: topicFilter || topRecurring.support[0]?.topic || '',
                  evidenceIds: [...topRecurring.support, ...topRecurring.exception].map(e => e.id),
                })}
              >
                整理成个人准则
              </button>
            ) : null}
          </div>
        </div>
      ) : topInvited ? (
        <div className="ws-methods-hero">
          <span className="ws-ctx-part">多次验证</span>
          <p><strong>{topInvited.action}</strong></p>
          <p className="ws-muted ws-small">
            在 {topInvited.counts.used} 篇独立发表稿中确认采用，{topInvited.counts.repeat} 次作者选择值得再试
            （其中数据对照 {topInvited.counts.measured} 篇、作者自评 {topInvited.selfCount} 篇
            {topInvited.stopCount ? `、另有 ${topInvited.stopCount} 篇反对记录` : ''}）。
          </p>
          <div className="ws-review-diag-actions">
            <button type="button" className="ws-link" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
              {expanded ? '收起详细记录' : '展开查看记录'}
            </button>
            {onInvitePrinciple ? (
              <button
                type="button"
                className="ws-link"
                onClick={() => onInvitePrinciple({
                  name: topInvited.action.slice(0, 24),
                  action: topInvited.action,
                  scope: topicFilter || topInvited.records.find(r => r.topic)?.topic || '',
                  evidenceIds: [],
                })}
              >
                邀请整理为准则
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="ws-muted ws-small">
          目前独立样本还不够自动归纳（支持文章满 3 篇或独立新稿试用满 3 篇且 2 次再试才会主动提醒）。你可以随时点「回看多篇」手动整理自己的批注和例外。
        </p>
      )}

      {/* 展开区按：经常出现 / 例外 / 我试过什么 排序 */}
      {(expanded || (!topRecurring && !topInvited && (noteSum.patterns.length > 0 || methodSum.methods.length > 0))) ? (
        <div className="ws-methods-groups">
          {noteSum.patterns.length ? (
            <section className="ws-methods-group" aria-label="经常出现">
              <h4>经常出现（按作者手选标签统计）</h4>
              <ul className="ws-review-lines">
                {noteSum.patterns.map(group => (
                  <li key={group.id} className="ws-methods-pattern-card">
                    <div className="ws-ins-block-head">
                      <strong>{group.part ? `${group.part} · ` : ''}{group.label}</strong>
                      <span className="ws-muted ws-small">
                        {group.recurring ? '反复出现 · ' : ''}支持 {group.supportCount} 篇{group.exceptionCount ? ` · 例外 ${group.exceptionCount} 篇` : ''}
                      </span>
                    </div>
                    <ul className="ws-methods-ev-list">
                      {group.support.map(ev => (
                        <li key={ev.id} className="ws-methods-ev-row">
                          <div className="ws-methods-ev-meta">
                            <strong>《{ev.title || '未命名'}》</strong>
                            <span className="ws-muted ws-small">
                              {[ev.sourceType || '留存摘录', ev.publishedAt, ev.topic].filter(Boolean).join(' · ')}
                            </span>
                          </div>
                          <blockquote className="ws-methods-excerpt">{ev.quote}</blockquote>
                          {editingEvId === ev.id ? (
                            <form className="ws-ctx-actual-form" onSubmit={e => { e.preventDefault(); void saveEvidenceEdit(ev) }}>
                              <input type="text" maxLength={80} value={editEvLabel} onChange={e => setEditEvLabel(e.target.value)} placeholder="归组标签（改同名可合并，改新名可拆分）" />
                              <select value={editEvSide} onChange={e => setEditEvSide(e.target.value)}>
                                <option value="support">经常出现（支持）</option>
                                <option value="exception">例外（反例）</option>
                              </select>
                              <button type="submit" className="ws-link" disabled={Boolean(pending)}>保存</button>
                              <button type="button" className="ws-link" onClick={() => setEditingEvId(null)}>取消</button>
                            </form>
                          ) : (
                            <div className="ws-review-diag-actions">
                              <button type="button" className="ws-link" disabled={Boolean(pending)}
                                onClick={() => { setEditingEvId(ev.id); setEditEvLabel(ev.label ?? ''); setEditEvSide(ev.side ?? 'support') }}>改组 / 拆分</button>
                              <button type="button" className="ws-link" disabled={Boolean(pending)}
                                onClick={() => void mutateGrowth('evidence.update', { id: ev.id, side: 'exception', expectedRevision: ev.revision ?? 0 })}>改标为例外</button>
                              {ev.groupingHistory?.length ? (
                                <button type="button" className="ws-link" disabled={Boolean(pending)}
                                  onClick={() => void mutateGrowth('evidence.undo', { id: ev.id, expectedRevision: ev.revision ?? 0 })}>撤销上次归组</button>
                              ) : null}
                              <button type="button" className="ws-link" disabled={Boolean(pending)}
                                onClick={() => void mutateGrowth('evidence.delete', { id: ev.id })}>移除</button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {allExceptions.length ? (
            <section className="ws-methods-group" aria-label="例外">
              <h4>例外（反例记录）</h4>
              <ul className="ws-methods-ev-list">
                {allExceptions.map(ev => (
                  <li key={ev.id} className="ws-methods-ev-row">
                    <div className="ws-methods-ev-meta">
                      <span className="ws-ctx-part">例外 · {ev.groupLabel}</span>
                      <strong>《{ev.title || '未命名'}》</strong>
                      <span className="ws-muted ws-small">{[ev.sourceType || '留存摘录', ev.publishedAt].filter(Boolean).join(' · ')}</span>
                    </div>
                    <blockquote className="ws-methods-excerpt">{ev.quote}</blockquote>
                    <div className="ws-review-diag-actions">
                      <button type="button" className="ws-link" disabled={Boolean(pending)}
                        onClick={() => void mutateGrowth('evidence.update', { id: ev.id, side: 'support', expectedRevision: ev.revision ?? 0 })}>改回经常出现</button>
                      {ev.groupingHistory?.length ? (
                        <button type="button" className="ws-link" disabled={Boolean(pending)}
                          onClick={() => void mutateGrowth('evidence.undo', { id: ev.id, expectedRevision: ev.revision ?? 0 })}>撤销上次归组</button>
                      ) : null}
                      <button type="button" className="ws-link" disabled={Boolean(pending)}
                        onClick={() => void mutateGrowth('evidence.delete', { id: ev.id })}>移除</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {methodSum.methods.length ? (
            <section className="ws-methods-group" aria-label="我试过什么">
              <h4>我试过什么（按独立发表稿去重）</h4>
              <ul className="ws-methods-ev-list">
                {methodSum.methods.map(m => (
                  <li key={m.methodId} className="ws-methods-ev-row">
                    <div className="ws-ins-block-head">
                      <strong>{m.action}</strong>
                      <span className="ws-muted ws-small">
                        采用 {m.counts.used} 篇 · 值得再试 {m.counts.repeat} 次 · 数据对照 {m.counts.measured} 篇 · 自评 {m.selfCount} 篇
                        {m.stopCount ? ` · 到此为止 ${m.stopCount} 篇` : ''}
                      </span>
                    </div>
                    {m.records.map(r => (
                      <p key={r.experimentId} className="ws-muted ws-small">
                        《{r.targetTitle}》（{r.publishedAt}）· 实际：{r.actual}
                        {r.result ? ` · 判断：${r.result === 'repeat' ? '值得再试' : r.result === 'stop' ? '到此为止' : '继续观察'}` : ' · 待判断'}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* 回看多篇：四步手选工作台（不调用任何模型） */}
      {workbenchOpen ? (
        <div className="ws-methods-workbench" aria-label="回看多篇工作台">
          <div className="ws-ins-block-head">
            <strong>回看多篇（纯本地手选，不发送全文或调用模型）</strong>
            <button type="button" className="ws-link" disabled={loadingCands} onClick={() => void loadCandidates()}>
              {loadingCands ? '读取中…' : '刷新本机批注'}
            </button>
          </div>
          {loadingCands && !candData ? <p className="ws-muted ws-small">正在扫描本机已生成的单篇复盘批注…</p> : null}
          {candData ? <>
            <div className="ws-methods-step">
              <strong>1. 选文（已有可用文本复盘 {candArticles.length} 篇）</strong>
              {candArticles.length ? (
                <ul className="ws-methods-pick-articles">
                  {candArticles.map(art => (
                    <li key={art.articleKey}>
                      <label>
                        <input
                          type="checkbox"
                          checked={selectedArticles.has(art.articleKey)}
                          onChange={() => toggleArticleSelect(art.articleKey)}
                        />
                        <span>《{art.title}》</span>
                        <small className="ws-muted">{[art.publishedAt, art.topic, `${art.notes.length} 条批注`].filter(Boolean).join(' · ')}</small>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : <p className="ws-muted ws-small">当前范围内还没有可用的本机文本复盘批注。</p>}
              {candData.missingReviewArticles?.length ? (
                <details className="ws-ctx-more">
                  <summary>尚未生成文本复盘的文章（{candData.missingReviewArticles.length} 篇）</summary>
                  <ul className="ws-methods-pick-articles">
                    {candData.missingReviewArticles.slice(0, 12).map(art => (
                      <li key={art.key}>
                        <span>《{art.title}》</span>
                        <small className="ws-muted">{art.publishedAt}</small>
                        {onOpenArticle ? (
                          <button type="button" className="ws-link" onClick={() => onOpenArticle(art.key)}>去补跑单篇复盘</button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>

            {visibleNotes.length ? (
              <div className="ws-methods-step">
                <strong>2–4. 确认短句、填归组标签并标明「支持 / 例外」</strong>
                <div className="ws-ctx-actual-form">
                  <input
                    type="text"
                    maxLength={80}
                    list="ws-methods-label-list"
                    value={draftLabel}
                    placeholder="填写归组标签（如：背景铺垫过长 / 开头直接给实测）"
                    onChange={e => setDraftLabel(e.target.value)}
                  />
                  <datalist id="ws-methods-label-list">
                    {existingLabels.map(l => <option key={l} value={l} />)}
                  </datalist>
                  <select aria-label="归类立场" value={draftSide} onChange={e => setDraftSide(e.target.value)}>
                    <option value="support">经常出现（支持）</option>
                    <option value="exception">例外（反例）</option>
                  </select>
                </div>
                <ul className="ws-methods-ev-list">
                  {visibleNotes.map(note => {
                    const nKey = `${note.articleKey}:${note.noteIndex}`
                    const over = note.quote.length > 200
                    return (
                      <li key={nKey} className="ws-methods-ev-row">
                        <div className="ws-methods-ev-meta">
                          <span className="ws-ctx-part">{note.part} · {note.decision}</span>
                          <strong>《{note.title}》</strong>
                          <small className="ws-muted">{note.summary}</small>
                        </div>
                        <blockquote className="ws-methods-excerpt">{note.quote}</blockquote>
                        {over ? (
                          <input
                            type="text"
                            maxLength={200}
                            value={excerptEdits[nKey] ?? note.quote.slice(0, 200)}
                            onChange={e => setExcerptEdits(prev => ({ ...prev, [nKey]: e.target.value }))}
                            placeholder="原句超 200 字，请截取连续片段"
                          />
                        ) : null}
                        <div className="ws-review-diag-actions">
                          <button
                            type="button"
                            className="ws-link"
                            disabled={Boolean(pending) || !draftLabel.trim()}
                            onClick={() => void keepNote(note)}
                          >
                            保留到「{draftLabel.trim() || '先填标签'}」（{draftSide === 'exception' ? '例外' : '支持'}）
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : selectedArticles.size === 0 ? (
              <p className="ws-muted ws-small">请先在上面勾选至少一篇文章，确认要保留的短句后再归组。</p>
            ) : null}
          </> : null}
        </div>
      ) : null}

      <section className="ws-methods-group" aria-label="个人写作准则">
        <div className="ws-ins-block-head">
          <h4>个人写作准则（按题材触发，默认暂停，不改写入技能）</h4>
          <button type="button" className="ws-link" onClick={() => (priFormOpen ? setPriFormOpen(false) : openPrincipleDraft({ scope: topicFilter }))}>
            {priFormOpen ? '收起表单' : '手动新建准则'}
          </button>
        </div>
        {priFormOpen ? (
          <form className="ws-ins-decision-form" onSubmit={submitPrinciple}>
            <label>准则名称（60 字以内）
              <input type="text" maxLength={60} required value={priName} placeholder="如：实测成果前置" onChange={e => setPriName(e.target.value)} />
            </label>
            <label>适用题材场景（必选，与草稿「题材标签」精确匹配）
              <input type="text" maxLength={40} required list="ws-pri-scope-list" value={priScope} placeholder="如：工具实测" onChange={e => setPriScope(e.target.value)} />
              <datalist id="ws-pri-scope-list">{topicOptions.map(t => <option key={t} value={t} />)}</datalist>
            </label>
            <label>具体做法（300 字以内）
              <textarea rows={2} maxLength={300} required value={priAction} placeholder="如：前两段先让读者看见成果，再讲背景与步骤" onChange={e => setPriAction(e.target.value)} />
            </label>
            <label>例外条件（可选，300 字以内）
              <textarea rows={2} maxLength={300} value={priException} placeholder="如：涉及账号安全时，先说清风险再给操作步骤" onChange={e => setPriException(e.target.value)} />
            </label>
            <p className="ws-muted ws-small">
              {priEvidenceIds.length ? `关联 ${priEvidenceIds.length} 条已保存证据` : '无来源证据，将标记为「自己定的」'}；新建后默认暂停，由你确认后才在适用草稿侧栏提醒。
            </p>
            <div className="ws-review-diag-actions">
              <button type="submit" className="ws-review-btn" disabled={Boolean(pending)}>保存准则</button>
              <button type="button" className="ws-link" onClick={() => setPriFormOpen(false)}>取消</button>
            </div>
          </form>
        ) : null}
        {principlesList.length ? (
          <ul className="ws-methods-ev-list">
            {principlesList.map(p => (
              <li key={p.id} className="ws-methods-ev-row">
                <div className="ws-ins-block-head">
                  <strong>{p.name}</strong>
                  <span className="ws-muted ws-small">
                    适用：{p.scope} · {p.origin === 'manual' ? '自己定的' : `依据 ${p.evidenceIds?.length ?? 0} 条证据`} · {p.needsReview ? '待复核（来源缺失）' : p.enabled ? '已启用' : '已暂停'}
                  </span>
                </div>
                <p className="ws-small">{p.action}</p>
                {p.exception ? <p className="ws-muted ws-small">例外：{p.exception}</p> : null}
                {p.lastUsedAt ? <p className="ws-muted ws-small">最近一次明确使用：{new Date(p.lastUsedAt).toLocaleString('zh-CN')}</p> : null}
                <div className="ws-review-diag-actions">
                  {p.needsReview ? (
                    <button type="button" className="ws-link" disabled={Boolean(pending)}
                      onClick={() => void mutateGrowth('principle.toggle', { id: p.id, enabled: true, confirmReview: true, expectedRevision: p.revision ?? 0 })}>
                      确认来源变化并恢复启用
                    </button>
                  ) : (
                    <button type="button" className="ws-link" disabled={Boolean(pending)}
                      onClick={() => void mutateGrowth('principle.toggle', { id: p.id, enabled: !p.enabled, expectedRevision: p.revision ?? 0 })}>
                      {p.enabled ? '暂停' : '确认启用'}
                    </button>
                  )}
                  <button type="button" className="ws-link" disabled={Boolean(pending)}
                    onClick={() => openPrincipleDraft({ id: p.id, revision: p.revision, name: p.name, scope: p.scope, action: p.action, exception: p.exception ?? '', evidenceIds: p.evidenceIds ?? [] })}>
                    编辑 / 补例外
                  </button>
                  <button type="button" className="ws-link" disabled={Boolean(pending)}
                    onClick={() => void mutateGrowth('principle.delete', { id: p.id })}>
                    删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="ws-muted ws-small">还没有个人写作准则。可以从上方达标规律整理，或随时点「手动新建准则」。</p>}
      </section>
    </div>
  )
}
