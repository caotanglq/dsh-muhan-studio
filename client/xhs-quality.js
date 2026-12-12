// Measure rendered glyphs in 1080 × 1440 coordinates. No model calls or DOM writes.
import { computeDomTopologySignature, missingXhsSvgCopy, numberTokens, stripHtmlToText, xhsFactText } from '../src/derive-shared.js'

const compact = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const metaSelector = 'footer,.cd-footer,small,[class*="badge"],[class*="folio"],[class*="page-no"]'

function intersects(a, b) {
  return b.right > b.left && b.bottom > b.top && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

function hasCollision(rects) {
  const sorted = [...rects].sort((a, b) => a.top - b.top)
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]
    for (let j = i + 1; j < sorted.length && sorted[j].top < a.bottom; j++) {
      const b = sorted[j]
      if (a.node === b.node) continue
      const width = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const height = Math.min(a.bottom, b.bottom) - b.top
      if (width > 10 && height > Math.min(a.bottom - a.top, b.bottom - b.top) * .42) return true
    }
  }
  return false
}

export function readXhsPage(root) {
  const board = root.getBoundingClientRect()
  const scale = board.height / 1440
  if (!scale || !board.width) return null
  const rect = r => ({
    left: (r.left - board.left) / scale, right: (r.right - board.left) / scale,
    top: (r.top - board.top) / scale, bottom: (r.bottom - board.top) / scale,
  })
  const cache = new Map()
  function bounds(el) {
    if (el === root) return { left:0, top:0, right:1080, bottom:1440, opacity:1, zoom:1 }
    if (cache.has(el)) return cache.get(el)
    const cs = getComputedStyle(el)
    const box = { ...bounds(el.parentElement) }
    box.opacity *= Number(cs.opacity)
    box.zoom *= parseFloat(cs.zoom) || 1
    if (cs.display === 'none') box.opacity = 0
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const r = rect(el.getBoundingClientRect())
      if (cs.overflowX !== 'visible') {
        box.left = Math.max(box.left, r.left)
        box.right = Math.min(box.right, r.right)
      }
      if (cs.overflowY !== 'visible') {
        box.top = Math.max(box.top, r.top)
        box.bottom = Math.min(box.bottom, r.bottom)
      }
    }
    cache.set(el, box)
    return box
  }

  const text = [], ink = []
  const range = document.createRange()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let clipped = false
  while (walker.nextNode()) {
    const node = walker.currentNode
    const el = node.parentElement
    const copy = node.textContent.trim()
    if (!copy || el.closest('style,script,[data-xhs-decor],.xhs-ambient-decor')) continue
    const svg = el.closest('svg')
    if (svg && !el.closest('text')) continue
    const cs = getComputedStyle(el)
    const box = bounds(el)
    const paint = svg ? cs.fill : cs.webkitTextFillColor || cs.color
    if (box.opacity < .12 || cs.visibility !== 'visible' || paint === 'none' ||
        (/^rgba\(.*,[ ]*0\)$/.test(paint) && cs.backgroundClip !== 'text')) continue
    range.selectNodeContents(node)
    let visible = false
    for (const raw of range.getClientRects()) {
      if (!raw.width || !raw.height) continue
      const r = rect(raw)
      if (!intersects(r, box)) { clipped = true; continue }
      if (r.left < box.left - 5 || r.right > box.right + 5 || r.top < box.top - 6 || r.bottom > box.bottom + 6) clipped = true
      ink.push({ ...r, node })
      visible = true
    }
    if (visible) text.push({
      copy, size: parseFloat(cs.fontSize) * box.zoom,
      meta: Boolean(el.closest(metaSelector)), font: cs.fontFamily, color: cs.color,
    })
  }
  const overlap = hasCollision(ink)
  let broken = false, distorted = false, artwork = false, pending = false, hasImage = false
  for (const el of root.querySelectorAll('img,svg')) {
    if (el.closest('.xhs-ambient-decor, [data-xhs-decor]') || bounds(el).opacity < .12) continue
    const img = el.localName === 'img'
    if (getComputedStyle(el).visibility !== 'visible') continue
    if (img && !el.complete) pending = true
    if (img && el.complete && !el.naturalWidth) broken = true
    const r = rect(el.getBoundingClientRect())
    const w = r.right - r.left, h = r.bottom - r.top
    if (w < 40 || h < 40 || !intersects(r, bounds(el))) continue
    if (img) hasImage = true
    if (img && getComputedStyle(el).objectFit === 'fill' && el.naturalWidth && el.naturalHeight) {
      const ratio = (w / h) / (el.naturalWidth / el.naturalHeight)
      if (ratio > 1.3 || ratio < .77) distorted = true
    }
    if (w * h > 90000) artwork = true
    ink.push(r)
  }
  let end = 0, gap = 0
  for (const r of ink.sort((a, b) => a.top - b.top)) {
    if (end) gap = Math.max(gap, r.top - end)
    end = Math.max(end, r.bottom)
  }
  return { text, gap, end, overlap, clipped, broken, distorted, pending, artwork, hasImage,
    fallback: root.dataset.fallbackApplied === '1',
    violations: (root.dataset.balanceViolations || '').split(',').filter(Boolean) }
}

function dominant(values) {
  const counts = new Map()
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1)
  return [...counts].find(([, n]) => n >= 3 && n >= values.length * .75)?.[0]
}

export function auditXhsDeck(cards, pages) {
  const results = []
  const interiors = []
  let pending = false
  cards.forEach((card, index) => {
    const page = pages[index]
    const issues = []
    const add = (label, advice, critical = false) => issues.push({ label, advice, critical })
    const { heading, lines = [], kind, html } = card
    if (!html) add('精绘未完成', '可用一键补绘恢复本页设计。', true)
    if (!page) pending = true
    else {
      pending ||= page.pending
      const { text, violations = [] } = page
      const copy = compact(text.map(t => t.copy).join(''))
      const title = compact(heading)
      const body = text.filter(t => !t.meta && compact(t.copy).length >= 6)
      const artPage = kind === 'cover' || kind === 'quote'
      if (html && (page.fallback || missingXhsSvgCopy(html))) add('已使用备用排版', '确认原有插画和文字是否齐全。')
      if ((!copy || (title && !/\p{L}/u.test(copy) && /\p{L}/u.test(title) && copy.length <= 4)) && (title || lines.length)) add('未检测到可见文字', '将标题和正文放回可见文字层，检查透明度与裁切。', true)
      else if (copy) {
        if (title.length >= 6 && !copy.includes(title) && ![...title].some((_, i) => i >= 2 && copy.includes(title.slice(i-2, i+1)))) {
          add('标题可能有改动', '核对标题与原稿的含义，保留关键字。')
        }
        if (!artPage && compact(lines.join('')).length >= 20 && copy.replace(title, '').length < 10) {
          add('正文可能缺失', '核对原稿并补全正文。', true)
        }
        const numbers = lines.join(' ').match(/\d+(?:\.\d+)?(?:%|％|万元|分钟|小时|秒|倍|次|页|套|个|天|元|万)/g) || []
        const actual = text.map(t => t.copy).join('').replace(/\s/g, '').replaceAll('％','%')
        const visibleNumbers = new Set(actual.match(/\d+(?:\.\d+)?(?:%|万元|分钟|小时|秒|倍|次|页|套|个|天|元|万)/g))
        const lost = [...new Set(numbers.filter(n => !visibleNumbers.has(n.replace('％','%'))))]
        if (lost.length) add('核对数字 ' + lost.slice(0, 3).join('、'), '和原文核对数字及单位，保留真实数据。')
      }
      if (page.clipped || violations.includes('canvas_overflow')) add('可能有裁切', '检查画布和容器边缘，优先调整换行与间距。', true)
      if (page.overlap || violations.includes('footer_overlap')) add('文字可能重叠', '分开相交的文字，给页脚预留独立空间。', true)
      if (page.broken) add('图片加载失败', '检查图片来源或重新选择原图。', true)
      else if (card.imageUrl && !page.pending && !page.hasImage) add('未看到配图', '核对原定截图是否需要出现在本页。')
      if (page.distorted) add('图片可能拉伸', '按原始比例完整展示图片。')
      if (violations.includes('low_contrast')) add('文字对比度低', '提高文字与底色的明暗对比。')
      const small = body.filter(t => t.size < 22)
      if (small.length && (small.length * 2 >= body.length || small.some(t => t.size < 16))) {
        add('正文偏小', '正文最小约 ' + Math.round(Math.min(...small.map(t => t.size))) + 'px，建议放大到 26px 以上。')
      }
      if (!artPage && !page.pending && (page.gap >= 320 || (page.end > 0 && page.end < 990))) {
        add('留白偏多', '检查是否有意留白，可放大正文或拉开段落层次。')
      }
      if (html && !artPage && kind !== 'end' && body.length && !page.fallback) {
        const lead = body.reduce((a, b) => a.size >= b.size ? a : b)
        interiors.push({ issues, font: lead.font, color: lead.color, art: page.artwork,
          layout: computeDomTopologySignature(html) })
      }
    }
    results.push({ index, issues })
  })
  if (!pending && interiors.length >= 4) {
    const common = key => dominant(interiors.map(p => p[key]))
    const font = common('font'), color = common('color'), art = common('art'), layout = common('layout')
    for (const p of interiors) {
      if (font && color && p.font !== font && p.color !== color) p.issues.push({ label:'字体与配色有变化', advice:'对照相邻内页，核对标题字体和配色。' })
      if (art && !p.art) p.issues.push({ label:'插画较少', advice:'核对是否需要延续其他内页的主视觉。' })
    }
    if (layout) interiors.find(p => p.layout === layout).issues.push({ label:'多页结构相似', advice:'如果内容适合，可将本页改用对比、流程或图解。' })
  }
  return { pending, pages: results.filter(p => p.issues.length) }
}

export function qualityPrompt(issues) {
  const instructions = [...issues].filter(issue => issue.label !== '精绘未完成').sort((a, b) => Number(!!b.critical) - Number(!!a.critical)).map(issue => issue.label + '，' + issue.advice)
  return ('只优化本页，延续同套字体、色彩与插画笔触，保留原文事实和数字。' + instructions.join('')).slice(0, 400)
}

// Historical runs store plain warning strings. Reconcile old folio warnings
// without modifying the record or suppressing a number still present elsewhere.
export function groupXhsWarnings(warnings = [], cards = []) {
  const groups = new Map()
  function add(key, label, advice, index, colors = []) {
    if (!groups.has(key)) groups.set(key, { label, advice, links: [] })
    const group = groups.get(key)
    if (index >= 0 && index < cards.length && !group.links.some(link => link.index === index)) {
      group.links.push({ index, colors })
    }
  }
  for (const message of warnings) {
    const page = /^第\s*(\d+)\s*页/.exec(message)
    const index = page ? Number(page[1]) - 1 : -1
    const card = cards[index]
    const detail = message.slice(page?.[0].length || 0)
    if (card && detail.startsWith('包含硬编码主色')) {
      add('palette', '固定配色', '换主题时，这些颜色可能保留原色。', index, detail.match(/#[\da-f]{6}\b/gi) || [])
      continue
    }
    if (card && detail.startsWith('卡片出现原文没有的数字：')) {
      const original = stripHtmlToText(card.html)
      const clean = xhsFactText(card.html, index + 1, cards.length)
      const before = new Set(numberTokens(original))
      const remaining = new Set(numberTokens([card.heading, card.accent, card.callout, ...(card.lines || []), clean].join(' ')))
      const tokens = detail.split('：')[1].split('、').filter(n =>
        original === clean || !before.has(n) || remaining.has(n))
      if (tokens.length) add('digits-' + tokens.join(','), '核对数字', '原文中未找到 ' + tokens.join('、'), index)
      continue
    }
    const advice = card && !detail.startsWith('与第') ? detail : message
    add('note-' + advice, card ? '页面建议' : '整套建议', advice, index)
  }
  return [...groups.values()]
}
