import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchHotlist, hotItemToPrepText, parseBaidu, parseDouyin, parseIthome, parseToutiao, parseWeibo, parseX, parseXFallback, parseXbangdan, resetHotlistCache } from '../src/hotlist.js'

test('parseWeibo 解析热搜词、热度与标签', () => {
  const items = parseWeibo({ data: { band_list: [
    { word: '女子买手机被强卖配件', num: 1325439, label_name: '热' },
    { word: '', num: 1 },
  ] } })
  assert.equal(items.length, 1)
  assert.equal(items[0].rank, 1)
  assert.equal(items[0].heat, 1325439)
  assert.equal(items[0].tag, '热')
  assert.match(items[0].url, /^https:\/\/s\.weibo\.com\/weibo\?q=/)
})

test('parseBaidu 跳过置顶条', () => {
  const items = parseBaidu({ data: { cards: [{ content: [{ content: [
    { isTop: true, word: '置顶', url: 'https://m.baidu.com/s?word=x' },
    { isTop: false, word: '实时热点', url: 'https://m.baidu.com/s?word=y', hotScore: 7801234 },
  ] }] }] } })
  assert.equal(items.length, 1)
  assert.equal(items[0].title, '实时热点')
  assert.equal(items[0].heat, 7801234)
})

test('parseToutiao 用 ClusterId 拼短链接', () => {
  const items = parseToutiao({ data: [{ Title: '头条热点', HotValue: '16406297', ClusterId: 7721627387732954687, Url: 'https://www.toutiao.com/trending/7721627387732954687/?long=query' }] })
  assert.equal(items[0].url, 'https://www.toutiao.com/trending/7721627387732954687/')
  assert.equal(items[0].heat, 16406297)
})

test('parseDouyin 解析抖音热点', () => {
  const items = parseDouyin({ data: { word_list: [{ word: '抖音热点词', hot_value: 11779295 }] } })
  assert.equal(items[0].title, '抖音热点词')
  assert.equal(items[0].heat, 11779295)
  assert.match(items[0].url, /^https:\/\/www\.douyin\.com\/search\//)
})

test('parseIthome 解析 RSS 条目', () => {
  const xml = '<rss><channel><item><title><![CDATA[芯片出货份额]]></title><link>https://www.ithome.com/0/1.htm</link></item><item><title>第二条</title><link>https://www.ithome.com/0/2.htm</link></item></channel></rss>'
  const items = parseIthome(xml)
  assert.equal(items.length, 2)
  assert.equal(items[0].title, '芯片出货份额')
  assert.equal(items[0].heat, null)
})

test('fetchHotlist 单源失败不影响其他源且走缓存', async () => {
  resetHotlistCache()
  let calls = 0
  const fakeFetch = async url => {
    calls++
    if (url.includes('weibo')) throw new Error('boom')
    if (url.includes('trends24')) return { ok: true, text: async () => '<ol class="trend-card__list"><li><a href="https://twitter.com/search?q=%23AI" class=trend-link>#AI</a><span data-count=100></span></li></ol>' }
    if (url.includes('xbangdan')) return { ok: true, text: async () => '<a href="/words/2026-12-21/">x</a><details id="hw-2" class="hwe-row" data-hwi data-c="ai"><summary><span class="hwe-t">AI话题</span><span class="hwe-m">AI 科技 · 10 帖</span><span class="hwe-r"><b>82.7万</b><i>曝光</i></span></summary></details>' }
    if (url.includes('ithome')) return { ok: true, text: async () => '<rss><item><title>t</title><link>https://www.ithome.com/0/1.htm</link></item></rss>' }
    if (url.includes('baidu')) return { ok: true, json: async () => ({ data: { cards: [{ content: [{ content: [{ word: 'b', url: 'https://m.baidu.com/s?word=b' }] }] }] } }) }
    if (url.includes('toutiao')) return { ok: true, json: async () => ({ data: [{ Title: 't', HotValue: '1', ClusterId: 1 }] }) }
    return { ok: true, json: async () => ({ data: { word_list: [{ word: 'd', hot_value: 2 }] } }) }
  }
  const data = await fetchHotlist(fakeFetch)
  assert.equal(data.sources.length, 7)
  assert.equal(data.sources[0].items.length, 0)
  assert.match(data.sources[0].error, /boom/)
  assert.equal(data.sources.filter(s => s.items.length).length, 6)
  const again = await fetchHotlist(fakeFetch)
  assert.equal(again, data)
  assert.equal(calls, 7)
  resetHotlistCache()
})

test('hotItemToPrepText 生成备稿纸条文本', () => {
  const text = hotItemToPrepText({ title: '某热点', url: 'https://example.com/x', source: '微博热搜', heat: 1325439 })
  assert.match(text, /某热点/)
  assert.match(text, /来源：微博热搜/)
  assert.match(text, /热度：1,325,439/)
  assert.match(text, /原文链接：https:\/\/example\.com\/x/)
})

test('parseX 只取 trends24 最新一张趋势卡，带推文量', () => {
  const html = `<ol class="trend-card__list">
    <li><span class=trend-name><a href="https://twitter.com/search?q=%23AI" class=trend-link>#AI</a><span class=tweet-count data-count=44046>44K</span></span></li>
    <li><span class=trend-name><a href="https://twitter.com/search?q=Hello" class=trend-link>Hello</a><span class=tweet-count data-count=""></span></span></li>
  </ol><ol class="trend-card__list">
    <li><span class=trend-name><a href="https://twitter.com/search?q=Old" class=trend-link>Old</a></span></li>
  </ol>`
  const items = parseX(html)
  assert.equal(items.length, 2)
  assert.equal(items[0].title, '#AI')
  assert.equal(items[0].heat, 44046)
  assert.equal(items[0].url, 'https://x.com/search?q=%23AI')
  assert.equal(items[1].heat, null)
})

test('parseXFallback 解析 getdaytrends 表格与推文量', () => {
  const html = '<td class="main"><a class="string" href="/trend/%23AI/">#AI</a><div class="desc"><span class="small text-muted">45.4K tweets</span></div></td>'
  const items = parseXFallback(html)
  assert.equal(items[0].title, '#AI')
  assert.equal(items[0].heat, 45400)
  assert.equal(items[0].url, 'https://x.com/search?q=%23AI')
})

test('parseXbangdan 只取 AI 科技分类，解析曝光与链接', () => {
  const html = `<a href="/words/2026-12-20/">昨天</a>
  <details id="hw-1" class="hwe-row hwe-top" data-hwi data-c="ent"><summary><span class="hwe-t">娱乐话题</span><span class="hwe-m">娱乐八卦 · 4 帖</span><span class="hwe-r"><b>89.7万</b><i>曝光</i></span></summary></details>
  <details id="hw-2" class="hwe-row" data-hwi data-c="ai"><summary><span class="hwe-t">A社大模型研究引热议</span><span class="hwe-m">AI 科技 · 158 帖 · 126 人在说</span><span class="hwe-r"><b>82.7万</b><i>曝光</i></span></summary></details>`
  const items = parseXbangdan(html, new Date('2026-12-21T15:00:00+08:00'))
  assert.equal(items.length, 1)
  assert.equal(items[0].title, 'A社大模型研究引热议')
  assert.equal(items[0].heat, 827000)
  assert.equal(items[0].url, 'https://xbangdan.com/words/#hw-2')
  assert.match(items[0].tag, /158 帖/)
  assert.doesNotMatch(items[0].tag, /过期/)
})

test('parseXbangdan 数据过期时标注数据日期', () => {
  const html = '<a href="/words/2026-11-20/">旧</a><details id="hw-1" class="hwe-row" data-hwi data-c="ai"><summary><span class="hwe-t">旧话题</span><span class="hwe-m">AI 科技</span><span class="hwe-r"><b>1万</b></span></summary></details>'
  const items = parseXbangdan(html, new Date('2026-12-21T15:00:00+08:00'))
  assert.match(items[0].tag, /数据日期 2026-11-20（可能已过期）/)
})
