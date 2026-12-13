import React from 'react'

const two = n => String(n).padStart(2, '0')

function Glyph({ name, size = 16 }) {
  const paths = {
    proof: 'M15 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 3v6h6M8 14l3 3 5-5',
    view: 'M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
    edit: 'm15 5 4 4M4 20l5-1L21 7a1.5 1.5 0 0 0 0-2l-2-2a1.5 1.5 0 0 0-2 0L5 15z',
    close: 'M6 6l12 12M18 6 6 18',
    check: 'm5 12 5 5 9-10',
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

function LocalPages({ report, cards, inspect, edit }) {
  if (!report.pages.length) return (
    <div className="ws-proof-empty" role="status">
      <Glyph name={report.pending ? 'proof' : 'check'} size={24} />
      {report.pending ? '正在检查文字和图片…' : '未发现明显的排版问题'}
    </div>
  )
  return report.pages.map(({ index, issues }) => {
    const title = cards[index]?.heading || `第 ${index + 1} 页`
    return (
      <section className="ws-proof-row" key={index} aria-label={`第 ${index + 1} 页`}>
        <button className="ws-proof-folio" type="button" onClick={() => inspect(index)} aria-label={`放大第 ${index + 1} 页`}>{two(index + 1)}</button>
        <div className="ws-proof-copy">
          <div className="ws-proof-line">
            <strong title={title}>{title}</strong>
            <button type="button" onClick={() => inspect(index)}><Glyph name="view" size={14} />看大图</button>
            <button type="button" className="ws-proof-edit" onClick={() => edit(index)}><Glyph name="edit" size={13} />调整</button>
          </div>
          {issues.map(({ label, advice, critical }) => (
            <p className={critical ? 'is-critical' : ''} key={label}>
              <b>{label}</b>{advice}
            </p>
          ))}
        </div>
      </section>
    )
  })
}

function GenerationNotes({ groups, edit }) {
  return groups.map(({ label, advice, links }) => (
    <section className="ws-proof-note" key={label + advice}>
      <strong>{label}</strong>
      <p>{advice}</p>
      {links.length > 0 && <div className="ws-proof-links">
        {links.map(({ index, colors }) => (
          <button type="button" key={index} onClick={() => edit(index)}
            title={[`调整第 ${index + 1} 页`, ...colors].join(' · ')}>
            第 {index + 1} 页
            {colors.length > 0 && <span>{colors.map(color => <i key={color} style={{ backgroundColor: color }} />)}</span>}
          </button>
        ))}
      </div>}
    </section>
  ))
}

function LayoutReview({ report, smartLayout, toggleLayout, disabled, inspect }) {
  const improved = report.improved || []
  return (
    <section className="ws-proof-layout">
      <div>
        <strong>智能排版</strong>
        <span role="status">{!smartLayout ? '保留原排版' : report.pending ? '正在试排…'
          : improved.length ? `已优化 ${improved.length} 页` : '沿用原排版'}</span>
        <button type="button" role="switch" aria-checked={smartLayout} aria-label="整套智能排版"
          disabled={disabled} onClick={toggleLayout}><i /></button>
      </div>
      {smartLayout && improved.length > 0 && (
        <div className="ws-proof-links">
          {improved.map(({ index, changes }) => (
            <button type="button" key={index} onClick={() => inspect(index)}>
              第 {index + 1} 页 · {changes}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export function XhsProofPanel({ report, groups, cards, inspect, edit, close, smartLayout, toggleLayout, disabled }) {
  const [history, setHistory] = React.useState(false)
  const showNotes = !report || (history && groups.length > 0)
  return (
    <>
      <header className="ws-proof-head">
        <span className="ws-proof-symbol"><Glyph name="proof" size={19} /></span>
        <h3>版面质检</h3>
        <span>共 {cards.length} 页</span>
        <button type="button" aria-label="关闭质检" onClick={close}><Glyph name="close" size={18} /></button>
      </header>
      <div className="ws-proof-switch" role="group" aria-label="质检内容">
        {report && <button type="button" aria-pressed={!showNotes} onClick={() => setHistory(false)}>
          当前排版 <span>{report.pending ? '…' : report.pages.length + ' 页'}</span>
        </button>}
        {groups.length > 0 && <button type="button" aria-pressed={showNotes} onClick={() => setHistory(true)}>
          生成建议 <span>{groups.length} 组</span>
        </button>}
      </div>
      <div className="ws-proof-body" key={showNotes ? 'notes' : 'current'} tabIndex={0} aria-label={showNotes ? '生成建议' : '当前排版'}>
        {!showNotes && toggleLayout && <LayoutReview report={report} smartLayout={smartLayout}
          toggleLayout={toggleLayout} disabled={disabled} inspect={inspect} />}
        {showNotes ? <GenerationNotes groups={groups} edit={edit} />
          : <LocalPages report={report} cards={cards} inspect={inspect} edit={edit} />}
      </div>
      <footer className="ws-proof-foot">
        {showNotes ? '生成时的记录，仅供参考' : '本地检查 · 编辑后自动复检'}
        <span>{!showNotes && toggleLayout ? '按当前排版导出' : '不影响导出'}</span>
      </footer>
    </>
  )
}
