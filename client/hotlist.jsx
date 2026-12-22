// 热点页：多平台热榜聚合，看到能写的热点随手存选题或送进备稿。
import React from 'react'
import { benchmarkAct, loadHotlist, loadPrep, setState, toast, useStudio } from './state.js'
import { EditorialMasthead } from './editorial-chrome.jsx'

const fmtHeat = n => {
  if (n == null) return ''
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}亿`
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`
  return Number(n).toLocaleString('zh-CN')
}

export function HotlistView() {
  const hotlist = useStudio(s => s.hotlist)
  const [platform, setPlatform] = React.useState('')
  const [query, setQuery] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [saved, setSaved] = React.useState(() => new Set())

  React.useEffect(() => { void loadHotlist() }, [])

  const sources = hotlist?.sources ?? []
  const current = sources.find(s => s.id === platform) ?? sources.find(s => s.items.length) ?? sources[0]
  const q = query.trim()
  const shown = (current?.items ?? []).filter(i => !q || i.title.includes(q))
  const total = sources.reduce((n, s) => n + s.items.length, 0)
  const fetchedTime = hotlist?.fetchedAt ? new Date(hotlist.fetchedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : ''

  const run = async (fn, okText) => {
    if (busy) return false
    setBusy(true)
    try {
      const ok = await fn()
      if (ok && okText) toast(okText)
      return ok
    } finally {
      setBusy(false)
    }
  }

  const refresh = () => run(async () => Boolean(await loadHotlist(true)), '热点已刷新')

  const saveTopic = item => run(async () => {
    const ok = await benchmarkAct('benchmark/topics', {
      title: item.title,
      url: item.url,
      account: current.name,
      note: item.heat ? `热度 ${fmtHeat(item.heat)}（${current.name}第 ${item.rank} 名）` : `${current.name}第 ${item.rank} 名`,
    })
    if (ok) setSaved(prev => new Set(prev).add(`${current.id}:${item.title}`))
    return ok
  }, '已存进对标选题库')

  const toPrep = item => run(async () => {
    const ok = await benchmarkAct('hotlist/to-prep', {
      title: item.title, url: item.url, source: current.name, heat: item.heat,
    }, { keepBenchmark: true })
    if (ok) {
      await loadPrep()
      setState({ module: 'prep' })
    }
    return ok
  }, '已送进备稿，在自由纸条里')

  return (
    <main className="ws-benchmark">
      <EditorialMasthead title="热点" meta={hotlist ? `${sources.length} 个平台 · ${total} 条${fetchedTime ? ` · ${fetchedTime} 更新` : ''}` : '正在抓取…'} />
      <p className="ws-muted ws-small ws-bm-lead">
        微博、百度、头条、抖音、X、AI中文圈、IT之家的实时热榜放一页。AI中文圈是 X 中文区近 24 小时的 AI 科技话题。看到能写的热点，存成选题或直接送进备稿。
      </p>
      <div className="ws-bm-tabs" role="tablist" aria-label="热点平台">
        {sources.map(s => (
          <button key={s.id} type="button" role="tab" aria-selected={current?.id === s.id}
            className={current?.id === s.id ? 'is-on' : ''} onClick={() => setPlatform(s.id)}>
            {s.name}{s.items.length ? ` ${s.items.length}` : ''}
          </button>
        ))}
        <span className="ws-grow" />
        <input
          className="ws-bm-search" type="search" aria-label="搜索热点" placeholder="搜索热点标题"
          value={query} onChange={e => setQuery(e.target.value)}
        />
        <button type="button" className="ws-btn" disabled={busy} onClick={() => void refresh()}>刷新</button>
      </div>

      {!hotlist ? <p className="ws-muted">正在抓取各平台热榜…</p> : !current ? (
        <p className="ws-muted">热榜暂时抓不到，点刷新再试。</p>
      ) : current.error ? (
        <p className="ws-muted" role="alert">{current.name}{current.error}，其他平台不受影响，稍后点刷新重试。</p>
      ) : shown.length ? (
        <ul className="ws-bm-list">
          {shown.map(item => {
            const isSaved = saved.has(`${current.id}:${item.title}`)
            return (
              <li key={`${item.rank}-${item.title}`} className="ws-bm-row">
                <span className={`ws-hot-rank${item.rank <= 3 ? ' is-top' : ''}`}>{item.rank}</span>
                <span className="ws-bm-topic-main">
                  <a className="ws-bm-name" href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
                  <span className="ws-bm-note">
                    {[current.name, item.heat ? `热度 ${fmtHeat(item.heat)}` : '', item.tag].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <button type="button" className="ws-btn" disabled={busy || isSaved} onClick={() => void saveTopic(item)}>
                  {isSaved ? '已存选题' : '存选题'}
                </button>
                <button type="button" className="ws-btn is-primary" disabled={busy} onClick={() => void toPrep(item)}>送进备稿</button>
              </li>
            )
          })}
        </ul>
      ) : <p className="ws-muted">没有匹配「{q}」的热点，换个关键词试试。</p>}
    </main>
  )
}
