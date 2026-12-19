import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderWechatHtml, STYLES } from '../src/layout.js'

test('文末关注卡使用公众号可识别的表格布局，避免 Flex 解析留下大块空白', async t => {
  for (const style of STYLES) {
    await t.test(style, async () => {
      const rendered = await renderWechatHtml('# 标题\n\n正文。', { style, followCard: true })
      const html = rendered.html
      const authorIndex = html.lastIndexOf('林月半子的AI笔记')
      assert.notEqual(authorIndex, -1, '关注卡作者应存在')
      const cardStart = html.lastIndexOf('<table role="presentation"', authorIndex)
      const cardEnd = html.indexOf('</table>', authorIndex)
      assert.notEqual(cardStart, -1, '关注卡应是 presentation table')
      assert.notEqual(cardEnd, -1, '关注卡表格应闭合')
      const card = html.slice(cardStart, cardEnd + '</table>'.length)
      assert.match(card, /<td\b/)
      assert.doesNotMatch(card, /display\s*:\s*flex/i)
      assert.match(card, /点个关注/)
    })
  }
})
