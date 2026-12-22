import assert from 'node:assert/strict'
import test from 'node:test'
import {
BENCHMARK_EMPTY, BENCHMARK_PRESETS, addAccount, addTopic, deleteAccount, deleteTopic,
filterAccounts, filterTopics, normalizeBenchmark, seedBenchmark, topicToPrepText,
} from '../src/benchmark.js'

test('预置名单 30-50 个且领域合法', () => {
assert.ok(BENCHMARK_PRESETS.length >= 30 && BENCHMARK_PRESETS.length <= 50)
const seeded = seedBenchmark(structuredClone(BENCHMARK_EMPTY))
assert.equal(seeded.accounts.length, BENCHMARK_PRESETS.length)
assert.equal(seeded.seeded, true)
})

test('删光预置后不再自动补回', () => {
const state = seedBenchmark(structuredClone(BENCHMARK_EMPTY))
state.accounts = []
assert.equal(seedBenchmark(state).accounts.length, 0)
})

test('添加/删除对标账号，重名拦截', () => {
const state = normalizeBenchmark(structuredClone(BENCHMARK_EMPTY))
const acc = addAccount(state, { name: ' 测试号 ', category: 'AI工具/科技', note: '标题好'})
assert.equal(acc.name, '测试号')
assert.throws(() => addAccount(state, { name: '测试号'}), /已经在对标库/)
assert.throws(() => addAccount(state, { name: ' '}), /请填写/)
assert.equal(addAccount(state, { name: '另一个', category: '不存在的领域'}).category, '其他')
deleteAccount(state, acc.id)
assert.equal(state.accounts.length, 1)
assert.throws(() => deleteAccount(state, 'nope'), /不存在/)
})

test('按领域筛选与搜索账号', () => {
const state = seedBenchmark(structuredClone(BENCHMARK_EMPTY))
const ai = filterAccounts(state.accounts, { category: 'AI工具/科技'})
assert.ok(ai.length >= 5 && ai.every(a => a.category === 'AI工具/科技'))
assert.equal(filterAccounts(state.accounts, { query: '十点'}).length, 1)
assert.equal(filterAccounts(state.accounts, {}).length, state.accounts.length)
})

test('添加/删除选题，链接与阅读量校验', () => {
const state = normalizeBenchmark(structuredClone(BENCHMARK_EMPTY))
const topic = addTopic(state, { title: '爆款标题', url: 'https://mp.weixin.qq.com/s/x', account: '十点读书', reads: '100,000', note: '钩子强'})
assert.equal(topic.reads, 100000)
assert.throws(() => addTopic(state, { title: 'x', url: 'mp.weixin.qq.com/s/x'}), /http/)
assert.throws(() => addTopic(state, { title: 'x', reads: '很多'}), /数字/)
assert.throws(() => addTopic(state, {}), /标题或文章链接/)
assert.equal(filterTopics(state.topics, { query: '十点'}).length, 1)
deleteTopic(state, topic.id)
assert.equal(state.topics.length, 0)
})

test('选题送备稿的素材文本包含标题/来源/阅读/链接/备注', () => {
const text = topicToPrepText({ title: 'T', account: 'A', reads: 100000, url: 'https://mp.weixin.qq.com/s/x', note: 'N'})
assert.match(text, /T/)
assert.match(text, /来源账号：A/)
assert.match(text, /阅读量：100,000/)
assert.match(text, /原文链接：https:\/\/mp\.weixin\.qq\.com\/s\/x/)
assert.match(text, /备注：N/)
assert.match(text, /不抄原文/)
})
