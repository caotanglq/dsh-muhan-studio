// 热点榜（轻量版）：多平台公开热榜聚合，服务端抓取 + 10 分钟缓存。
// 只参考「多信源热榜」形态，数据源为各平台公开接口；单源失败不影响其他源。
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

const num = v => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}
const item = (title, url, heat = null, tag = '') => ({ title: String(title ?? '').trim(), url: String(url ?? ''), heat: num(heat), tag: String(tag ?? '') })
const cleanItems = list => list.filter(i => i.title).slice(0, 50).map((i, idx) => ({ rank: idx + 1, ...i }))

export function parseWeibo(data) {
  const list = data?.data?.band_list ?? []
  return cleanItems(list.map(b => item(
    b.word,
    `https://s.weibo.com/weibo?q=${encodeURIComponent(`#${b.word}#`)}`,
    b.num,
    b.label_name || '',
  )))
}

export function parseBaidu(data) {
  const cards = data?.data?.cards ?? []
  const list = cards.flatMap(c => (c.content ?? []).flatMap(x => x.content ?? []))
  return cleanItems(list.filter(x => !x.isTop).map(x => item(x.word, x.url, x.hotScore ?? x.score)))
}

export function parseToutiao(data) {
  const list = data?.data ?? []
  return cleanItems(list.map(x => {
    // ClusterId 是大整数，JSON 解析会丢精度，从 Url 里取原始 id 拼短链接。
    const id = /\/trending\/(\d+)\//.exec(String(x.Url ?? ''))?.[1]
    return item(x.Title, id ? `https://www.toutiao.com/trending/${id}/` : x.Url, x.HotValue)
  }))
}

export function parseDouyin(data) {
  const list = data?.data?.word_list ?? []
  return cleanItems(list.map(x => item(
    x.word,
    `https://www.douyin.com/search/${encodeURIComponent(x.word)}`,
    x.hot_value,
  )))
}

export function parseIthome(xml) {
  const text = String(xml ?? '')
  const items = [...text.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const block = m[1]
    const pick = tag => {
      const hit = new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`).exec(block)
      return hit ? hit[1].trim() : ''
    }
    return item(pick('title').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))), pick('link'))
  })
  return cleanItems(items)
}

export function parseX(html) {
  const text = String(html ?? '')
  // trends24 首页按小时排多张趋势卡，第一张是最新一小时的全球趋势。
  const card = /class="?trend-card[^>]*>([\s\S]*?)<\/ol>/.exec(text)?.[1] ?? ''
  const items = [...card.matchAll(/<li[^>]*>[\s\S]*?<a href="([^"]+)"[^>]*class="?trend-link[^>]*>([\s\S]*?)<\/a>(?:[\s\S]*?data-count="?(\d*)"?)?/g)]
    .map(m => item(
      m[2].replace(/<[^>]+>/g, ''),
      m[1].replace('https://twitter.com/', 'https://x.com/'),
      m[3] ? Number(m[3]) : null,
    ))
  return cleanItems(items)
}

export function parseXFallback(html) {
  const text = String(html ?? '')
  const items = [...text.matchAll(/<a class="string" href="\/trend\/([^"]+)\/">([\s\S]*?)<\/a>(?:[\s\S]*?<span class="small text-muted">([\d.]+)([KM]?) tweets<\/span>)?/g)]
    .map(m => item(
      m[2].replace(/<[^>]+>/g, ''),
      `https://x.com/search?q=${m[1]}`,
      m[3] ? Math.round(Number(m[3]) * (m[4] === 'M' ? 1e6 : m[4] === 'K' ? 1e3 : 1)) : null,
    ))
  return cleanItems(items)
}

const stripTags = v => String(v ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim()

export function parseXbangdan(html, now = new Date()) {
  const text = String(html ?? '')
  // 页面归档日期用来判断新鲜度：最新归档明显过期时在标签里标出数据日期，不冒充实时。
  const dates = [...text.matchAll(/\/words\/(\d{4}-\d{2}-\d{2})\//g)].map(m => m[1]).sort()
  const latest = dates[dates.length - 1] ?? ''
  const staleDays = latest ? Math.floor((now - new Date(`${latest}T23:59:59+08:00`)) / 86400000) : 0
  const staleNote = staleDays > 2 ? `数据日期 ${latest}（可能已过期）` : ''
  const rows = [...text.matchAll(/<details id="hw-(\d+)" class="hwe-row[^"]*" data-hwi data-c="([^"]*)"[^>]*>([\s\S]*?)<\/details>/g)]
  const items = rows
    .filter(m => m[2] === 'ai')
    .map(m => {
      const block = m[3]
      const title = stripTags(/class="hwe-t">([\s\S]*?)<\/span>/.exec(block)?.[1])
      const meta = stripTags(/class="hwe-m">([\s\S]*?)<\/span>/.exec(block)?.[1])
      const heatText = stripTags(/class="hwe-r"><b>([\s\S]*?)<\/b>/.exec(block)?.[1])
      const heatMatch = /([\d.]+)\s*(亿|万)?/.exec(heatText)
      const heat = heatMatch ? Math.round(Number(heatMatch[1]) * (heatMatch[2] === '亿' ? 1e8 : heatMatch[2] === '万' ? 1e4 : 1)) : null
      const tag = [staleNote, meta].filter(Boolean).join(' · ')
      return item(title, `https://xbangdan.com/words/#hw-${m[1]}`, heat, tag)
    })
  return cleanItems(items)
}

export function parseQbitai(xml) {
  return parseIthome(xml).map(i => ({ ...i, tag: '量子位（备用源，X榜单抓不到时显示）' }))
}

export const HOTLIST_SOURCES = [
  { id: 'weibo', name: '微博热搜', url: 'https://weibo.com/ajax/statuses/hot_band', referer: 'https://weibo.com/', parse: parseWeibo },
  { id: 'baidu', name: '百度热搜', url: 'https://top.baidu.com/api/board?platform=wise&tab=realtime', referer: 'https://top.baidu.com/', parse: parseBaidu },
  { id: 'toutiao', name: '今日头条', url: 'https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc', referer: 'https://www.toutiao.com/', parse: parseToutiao },
  { id: 'douyin', name: '抖音热点', url: 'https://www.douyin.com/aweme/v1/web/hot/search/list/?device_platform=webapp&aid=6383&channel=channel_pc_web&detail_list=1', referer: 'https://www.douyin.com/', parse: parseDouyin },
  { id: 'x', name: 'X 热点', url: 'https://trends24.in/', referer: 'https://trends24.in/', parse: parseX, text: true, fallback: { url: 'https://getdaytrends.com/', referer: 'https://getdaytrends.com/', parse: parseXFallback } },
  { id: 'aicircle', name: 'AI中文圈', url: 'https://xbangdan.com/words/', referer: 'https://xbangdan.com/', parse: parseXbangdan, text: true, fallback: { url: 'https://www.qbitai.com/feed', referer: 'https://www.qbitai.com/', parse: parseQbitai } },
  { id: 'ithome', name: 'IT之家', url: 'https://www.ithome.com/rss/', referer: 'https://www.ithome.com/', parse: parseIthome, text: true },
]

// 在线预览的假 fetch 需要放行的热榜域名（真实抓取）。
export const HOTLIST_HOSTS = ['weibo.com', 'top.baidu.com', 'www.toutiao.com', 'www.douyin.com', 'www.ithome.com', 'trends24.in', 'getdaytrends.com', 'xbangdan.com', 'www.qbitai.com']

const CACHE_MS = 10 * 60 * 1000
let cache = null

async function fetchOne(source, fetchImpl) {
  const res = await fetchImpl(source.url, {
    headers: { 'user-agent': UA, referer: source.referer, accept: source.text ? 'text/html,application/xhtml+xml,*/*' : 'application/json, text/plain, */*' },
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const items = source.parse(source.text ? await res.text() : await res.json())
  if (!items.length) throw new Error('返回为空')
  return items
}

async function fetchSource(source, fetchImpl) {
  try {
    return await fetchOne(source, fetchImpl)
  } catch (err) {
    if (!source.fallback) throw err
    return fetchOne({ ...source.fallback, text: true }, fetchImpl)
  }
}

export async function fetchHotlist(fetchImpl = fetch, { force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.data
  const settled = await Promise.allSettled(HOTLIST_SOURCES.map(s => fetchSource(s, fetchImpl)))
  const sources = HOTLIST_SOURCES.map((s, i) => {
    const r = settled[i]
    return r.status === 'fulfilled'
      ? { id: s.id, name: s.name, items: r.value, error: '' }
      : { id: s.id, name: s.name, items: [], error: `抓取失败：${r.reason?.message || r.reason}` }
  })
  const data = { fetchedAt: new Date().toISOString(), sources }
  // 至少一个源成功才缓存，全部失败时下次打开重试。
  if (sources.some(s => s.items.length)) cache = { at: Date.now(), data }
  return data
}

export function resetHotlistCache() { cache = null }

/** 热点送进备稿的纸条文本（与对标选题同格式）。 */
export function hotItemToPrepText({ title, url, source, heat } = {}) {
  const lines = [String(title ?? '').trim()]
  if (source) lines.push(`来源：${source}`)
  if (num(heat)) lines.push(`热度：${num(heat).toLocaleString('zh-CN')}`)
  if (url) lines.push(`原文链接：${url}`)
  lines.push('参考角度：这个热点公众号能从哪个切口写，借势不蹭硬。')
  return lines.join('\n')
}
