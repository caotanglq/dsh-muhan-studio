// 公众号对标（免费版）：对标账号库 + 选题库的纯逻辑。
// 形态参考公开的对标库产品，数据全部自建：预置名单只放公开知名的号名与领域，
// 不含任何第三方抓取数据；阅读量等指标由用户手填。
const randomUUID = () => globalThis.crypto.randomUUID()

export const BENCHMARK_EMPTY = { v: 1, seeded: false, accounts: [], topics: []}

export const BENCHMARK_CATEGORIES = [
'AI工具/科技', '职场成长', '情感生活', '财经商业', '健康养生', '育儿教育', '文化读书', '其他',
]

// 预置对标名单：公开知名公众号的名称与领域（自行整理），用户可自由删除。
export const BENCHMARK_PRESETS = [
['量子位', 'AI工具/科技'], ['机器之心', 'AI工具/科技'], ['新智元', 'AI工具/科技'],
['差评', 'AI工具/科技'], ['虎嗅APP', 'AI工具/科技'], ['36氪', 'AI工具/科技'],
['APPSO', 'AI工具/科技'], ['数字尾巴', 'AI工具/科技'],
['粥左罗', '职场成长'], ['秋叶PPT', '职场成长'], ['叶武滨', '职场成长'],
['行动派DreamList', '职场成长'], ['笔记侠', '职场成长'], ['环球人力资源智库', '职场成长'],
['十点读书', '情感生活'], ['夜听', '情感生活'], ['洞见', '情感生活'],
['读者', '情感生活'], ['每晚一卷书', '情感生活'], ['物道', '情感生活'],
['吴晓波频道', '财经商业'], ['财经早餐', '财经商业'], ['正和岛', '财经商业'],
['格隆汇', '财经商业'], ['商业周刊中文版', '财经商业'], ['市界', '财经商业'],
['丁香医生', '健康养生'], ['39健康网', '健康养生'], ['家庭医生', '健康养生'],
['养生中国', '健康养生'], ['腾讯医典', '健康养生'],
['年糕妈妈', '育儿教育'], ['小花生网', '育儿教育'], ['凯叔讲故事', '育儿教育'],
['东西儿童教育', '育儿教育'], ['常青藤爸爸', '育儿教育'],
['单读', '文化读书'], ['看理想', '文化读书'], ['三联生活周刊', '文化读书'],
['人物', '文化读书'], ['新周刊', '文化读书'],
].map(([name, category]) => ({ name, category}))

const clean = (v, max = 200) => String(v?? '').trim().slice(0, max)
const now = () => new Date().toISOString()

function fail(message, status = 400) {
throw Object.assign(new Error(message), { status})
}

export function normalizeBenchmark(state) {
const base = state && typeof state === 'object'? state: {}
return {
v: 1,
seeded: Boolean(base.seeded),
accounts: Array.isArray(base.accounts)? base.accounts: [],
topics: Array.isArray(base.topics)? base.topics: [],
}
}

/** 首次打开时写入预置名单；用户删光后不会再自动补回。 */
export function seedBenchmark(state) {
const next = normalizeBenchmark(state)
if (next.seeded) return next
next.seeded = true
if (!next.accounts.length) {
next.accounts = BENCHMARK_PRESETS.map(p => ({
id: randomUUID(), name: p.name, category: p.category, note: '', preset: true, createdAt: now(),
}))
}
return next
}

export function addAccount(state, input = {}) {
const name = clean(input.name, 60)
if (!name) fail('请填写公众号名称。')
const category = BENCHMARK_CATEGORIES.includes(clean(input.category, 30))? clean(input.category, 30): '其他'
if (state.accounts.some(a => a.name === name)) fail(`「${name}」已经在对标库里了。`, 409)
const account = { id: randomUUID(), name, category, note: clean(input.note, 300), preset: false, createdAt: now()}
state.accounts.unshift(account)
return account
}

export function deleteAccount(state, id) {
const index = state.accounts.findIndex(a => a.id === id)
if (index < 0) fail('对标账号不存在。', 404)
return state.accounts.splice(index, 1)[0]
}

export function addTopic(state, input = {}) {
const title = clean(input.title, 200)
const url = clean(input.url, 500)
if (!title &&!url) fail('请填写选题标题或文章链接。')
if (url &&!/^https?:\/\//i.test(url)) fail('链接要以 http:// 或 https:// 开头。')
const readsRaw = clean(input.reads, 20).replace(/[,，\s]/g, '')
const reads = readsRaw? Number(readsRaw): null
if (readsRaw && (!Number.isFinite(reads) || reads < 0)) fail('阅读量请填数字。')
const topic = {
id: randomUUID(),
title: title || url,
url,
account: clean(input.account, 60),
note: clean(input.note, 500),
reads,
createdAt: now(),
}
state.topics.unshift(topic)
return topic
}

export function deleteTopic(state, id) {
const index = state.topics.findIndex(t => t.id === id)
if (index < 0) fail('选题不存在。', 404)
return state.topics.splice(index, 1)[0]
}

export function filterAccounts(accounts, { category = '全部', query = ''} = {}) {
const q = clean(query, 60).toLowerCase()
return (accounts?? []).filter(a =>
(category === '全部' || a.category === category)
&& (!q || `${a.name} ${a.category} ${a.note?? ''}`.toLowerCase().includes(q)))
}

export function filterTopics(topics, { query = ''} = {}) {
const q = clean(query, 60).toLowerCase()
if (!q) return topics?? []
return (topics?? []).filter(t =>
`${t.title} ${t.account?? ''} ${t.note?? ''}`.toLowerCase().includes(q))
}

/** 选题送进备稿时写进纸条的素材文本。 */
export function topicToPrepText(topic) {
const lines = [`${topic.title}`]
if (topic.account) lines.push(`来源账号：${topic.account}`)
if (topic.reads!= null) lines.push(`阅读量：${Number(topic.reads).toLocaleString('zh-CN')}`)
if (topic.url) lines.push(`原文链接：${topic.url}`)
if (topic.note) lines.push(`备注：${topic.note}`)
lines.push('参考角度：标题套路 / 选题切口 / 结构节奏，借鉴方法不抄原文。')
return lines.join('\n')
}
