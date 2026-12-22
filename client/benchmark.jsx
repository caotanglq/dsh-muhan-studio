// 对标页（免费版）：对标账号库 + 选题库，数据存服务端 benchmark.json。
// 选题一键送进备稿（自由纸条），再走备稿→成稿流程。
import React from 'react'
import { benchmarkAct, loadBenchmark, loadPrep, setState, toast, useStudio } from './state.js'
import { filterAccounts, filterTopics } from '../src/benchmark.js'
import { EditorialMasthead } from './editorial-chrome.jsx'

const fmtReads = n => (n == null ? '' : Number(n).toLocaleString('zh-CN'))

export function BenchmarkView() {
  const benchmark = useStudio(s => s.benchmark)
  const [tab, setTab] = React.useState('accounts')
  const [category, setCategory] = React.useState('全部')
  const [query, setQuery] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [accForm, setAccForm] = React.useState({ name: '', category: 'AI工具/科技', note: '' })
  const [topicForm, setTopicForm] = React.useState({ title: '', url: '', account: '', reads: '', note: '' })

  React.useEffect(() => { void loadBenchmark() }, [])

  const accounts = benchmark?.accounts ?? []
  const topics = benchmark?.topics ?? []
  const categories = benchmark?.categories ?? []
  const shownAccounts = filterAccounts(accounts, { category, query })
  const shownTopics = filterTopics(topics, { query })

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

  const addAccount = () => run(async () => {
    if (!accForm.name.trim()) { toast('先填公众号名称', true); return false }
    const ok = await benchmarkAct('benchmark/accounts', accForm)
    if (ok) setAccForm({ name: '', category: accForm.category, note: '' })
    return ok
  }, '已加入对标库')

  const addTopic = () => run(async () => {
    if (!topicForm.title.trim() && !topicForm.url.trim()) { toast('先填选题标题或文章链接', true); return false }
    const ok = await benchmarkAct('benchmark/topics', topicForm)
    if (ok) setTopicForm({ title: '', url: '', account: topicForm.account, reads: '', note: '' })
    return ok
  }, '选题已收藏')

  const toPrep = topic => run(async () => {
    const ok = await benchmarkAct('benchmark/topics/to-prep', { id: topic.id }, { keepBenchmark: true })
    if (ok) {
      await loadPrep()
      setState({ module: 'prep' })
    }
    return ok
  }, '已送进备稿，在自由纸条里')

  return (
    <main className="ws-benchmark">
      <EditorialMasthead title="对标" meta={`对标账号 ${accounts.length} · 选题 ${topics.length}`} />
      <p className="ws-muted ws-small ws-bm-lead">
        把同赛道的好号和爆款选题收在这里，看到好标题随手收藏，一键送进备稿接着写。阅读量自己手填，不接付费接口。
      </p>
      <div className="ws-bm-tabs" role="tablist" aria-label="对标库">
        <button type="button" role="tab" aria-selected={tab === 'accounts'} className={tab === 'accounts' ? 'is-on' : ''} onClick={() => setTab('accounts')}>对标账号</button>
        <button type="button" role="tab" aria-selected={tab === 'topics'} className={tab === 'topics' ? 'is-on' : ''} onClick={() => setTab('topics')}>选题库</button>
        <span className="ws-grow" />
        <input
          className="ws-bm-search" type="search" aria-label="搜索" placeholder={tab === 'accounts' ? '搜索账号 / 领域 / 备注' : '搜索选题 / 账号 / 备注'}
          value={query} onChange={e => setQuery(e.target.value)}
        />
      </div>

      {!benchmark ? <p className="ws-muted">正在打开对标库…</p> : tab === 'accounts' ? (
        <>
          <div className="ws-bm-cats">
            {['全部', ...categories].map(c => (
              <button key={c} type="button" className={category === c ? 'is-on' : ''} onClick={() => setCategory(c)}>
                {c}{c === '全部' ? ` ${accounts.length}` : ` ${accounts.filter(a => a.category === c).length}`}
              </button>
            ))}
          </div>
          <form className="ws-bm-form" onSubmit={e => { e.preventDefault(); void addAccount() }}>
            <label className="ws-field"><span>公众号名称</span>
              <input value={accForm.name} onChange={e => setAccForm({ ...accForm, name: e.target.value })} placeholder="例如：十点读书" />
            </label>
            <label className="ws-field"><span>领域</span>
              <select value={accForm.category} onChange={e => setAccForm({ ...accForm, category: e.target.value })}>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="ws-field ws-bm-grow"><span>备注（为什么对标它）</span>
              <input value={accForm.note} onChange={e => setAccForm({ ...accForm, note: e.target.value })} placeholder="标题套路、更新节奏、变现方式…" />
            </label>
            <button type="submit" className="ws-btn is-primary" disabled={busy}>添加账号</button>
          </form>
          {shownAccounts.length ? (
            <ul className="ws-bm-list">
              {shownAccounts.map(a => (
                <li key={a.id} className="ws-bm-row">
                  <span className="ws-bm-name">{a.name}</span>
                  <span className="ws-bm-cat">{a.category}</span>
                  <span className="ws-bm-note">{a.note || (a.preset ? '预置名单' : '')}</span>
                  <button type="button" className="ws-btn" disabled={busy}
                    onClick={() => { setTab('topics'); setTopicForm(f => ({ ...f, account: a.name })) }}>记选题</button>
                  <button type="button" className="ws-btn is-danger-ghost" disabled={busy}
                    onClick={() => void run(() => benchmarkAct('benchmark/accounts/delete', { id: a.id }), '已删除')}>删除</button>
                </li>
              ))}
            </ul>
          ) : <p className="ws-muted">这个领域还没有对标账号，用上面的表单加第一个。</p>}
        </>
      ) : (
        <>
          <form className="ws-bm-form ws-bm-form-topic" onSubmit={e => { e.preventDefault(); void addTopic() }}>
            <label className="ws-field ws-bm-grow"><span>选题标题</span>
              <input value={topicForm.title} onChange={e => setTopicForm({ ...topicForm, title: e.target.value })} placeholder="爆款文章的标题" />
            </label>
            <label className="ws-field ws-bm-grow"><span>文章链接</span>
              <input value={topicForm.url} onChange={e => setTopicForm({ ...topicForm, url: e.target.value })} placeholder="https://mp.weixin.qq.com/s/…" />
            </label>
            <label className="ws-field"><span>来源账号</span>
              <input value={topicForm.account} onChange={e => setTopicForm({ ...topicForm, account: e.target.value })} list="ws-bm-account-names" placeholder="哪个号发的" />
              <datalist id="ws-bm-account-names">{accounts.map(a => <option key={a.id} value={a.name} />)}</datalist>
            </label>
            <label className="ws-field ws-bm-reads"><span>阅读量（手填）</span>
              <input value={topicForm.reads} onChange={e => setTopicForm({ ...topicForm, reads: e.target.value })} placeholder="100000" inputMode="numeric" />
            </label>
            <label className="ws-field ws-bm-grow"><span>备注（为什么火 / 怎么借鉴）</span>
              <input value={topicForm.note} onChange={e => setTopicForm({ ...topicForm, note: e.target.value })} placeholder="标题钩子、切口、结构…" />
            </label>
            <button type="submit" className="ws-btn is-primary" disabled={busy}>收藏选题</button>
          </form>
          {shownTopics.length ? (
            <ul className="ws-bm-list">
              {shownTopics.map(t => (
                <li key={t.id} className="ws-bm-row">
                  <span className="ws-bm-topic-main">
                    {t.url
                      ? <a className="ws-bm-name" href={t.url} target="_blank" rel="noreferrer">{t.title}</a>
                      : <span className="ws-bm-name">{t.title}</span>}
                    <span className="ws-bm-note">
                      {[t.account, t.reads != null ? `阅读 ${fmtReads(t.reads)}` : '', t.note].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <button type="button" className="ws-btn is-primary" disabled={busy} onClick={() => void toPrep(t)}>送进备稿</button>
                  <button type="button" className="ws-btn is-danger-ghost" disabled={busy}
                    onClick={() => void run(() => benchmarkAct('benchmark/topics/delete', { id: t.id }), '已删除')}>删除</button>
                </li>
              ))}
            </ul>
          ) : <p className="ws-muted">还没有选题。刷到爆款文章，把标题和链接粘到上面收藏。</p>}
        </>
      )}
    </main>
  )
}
