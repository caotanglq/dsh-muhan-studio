import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { imageHost, uploadLocalImage, uploadInlineImage, transferFeishuImages, readLocalImage, resolveLocalImageBuffer, isLocalImageUrl } from '../src/image-host.js'
import { contentImageUrls } from '../src/wechat.js'
import { runPreflight } from '../src/preflight.js'

const PNG = Buffer.from('89504e470d0a1a0a00000000', 'hex')
const JPG = Buffer.from('ffd8ff0000', 'hex')

test('本地图床保存图片并返回本地地址，重复内容同一地址', async () => {
  const root = await mkdtemp(join(tmpdir(), 'local-host-'))
  const host = imageHost({ imageHost: 'local' }, root)
  assert.equal(host.kind, 'local')
  const url = await uploadLocalImage(JPG, host, async () => assert.fail('本地图床不应联网'))
  assert.ok(isLocalImageUrl(url))
  assert.equal(await uploadLocalImage(JPG, host), url)
  const parsed = new URLSearchParams(url.split('?')[1])
  const { buffer, mimeType } = await readLocalImage(root, parsed.get('id'), parsed.get('ext'))
  assert.deepEqual(buffer, JPG)
  assert.equal(mimeType, 'image/jpeg')
  assert.deepEqual(await resolveLocalImageBuffer(root, url), JPG)
  const file = await readFile(join(root, 'local-images', `${parsed.get('id')}.jpg`))
  assert.deepEqual(file, JPG)
})

test('没配公网图床时自动落到本地图床，配齐时用公网图床', async () => {
  const root = await mkdtemp(join(tmpdir(), 'local-host-'))
  assert.equal(imageHost({}, root).kind, 'local')
  assert.equal(imageHost({ imageHost: 'cloudinary', cloudinary: {} }, root).kind, 'local')
  assert.equal(imageHost({ imageHost: 'r2', r2: {} }, root).kind, 'local')
  assert.equal(imageHost({
    imageHost: 'cloudinary',
    cloudinary: { cloudName: 'demo', apiKey: 'k', apiSecret: 's' },
  }, root).kind, 'cloudinary')
  assert.equal(imageHost({ imageHost: 'local' }), null)
})

test('本地图床插图与飞书转存都落本地文件', async () => {
  const root = await mkdtemp(join(tmpdir(), 'local-host-'))
  const host = imageHost({ imageHost: 'local' }, root)
  const inlineUrl = await uploadInlineImage(PNG, host, { articleId: 'a1', assetId: 'x1' })
  assert.ok(isLocalImageUrl(inlineUrl))
  const seen = []
  const error = await transferFeishuImages(
    ['https://feishu.cn/img1'],
    host,
    (url, result) => seen.push([url, result]),
    async () => new Response(JPG, { status: 200 }),
  )
  assert.equal(error, null)
  assert.ok(isLocalImageUrl(seen[0][1]))
})

test('本地图床图片参与草稿转存挑选，体检只提醒不阻断', async () => {
  const root = await mkdtemp(join(tmpdir(), 'local-host-'))
  const host = imageHost({ imageHost: 'local' }, root)
  const url = await uploadLocalImage(JPG, host)
  assert.deepEqual(contentImageUrls(`<p><img src="${url}"></p>`), [url])
  const result = runPreflight({ title: '标题', markdown: `# 标题\n\n![图](${url})\n` })
  const item = result.items.find(i => i.id === 'local-host-image')
  assert.ok(item)
  assert.equal(item.severity, 'warn')
  assert.equal(result.items.some(i => i.id === 'local-image'), false)
})

test('本地图床拒绝无效图片和路径穿越', async () => {
  const root = await mkdtemp(join(tmpdir(), 'local-host-'))
  const host = imageHost({ imageHost: 'local' }, root)
  await assert.rejects(uploadLocalImage(Buffer.from('not an image'), host), /PNG、JPEG、GIF 或 WebP/)
  await assert.rejects(readLocalImage(root, '../etc/passwd', 'jpg'), /不存在/)
  assert.equal(isLocalImageUrl('wechat-studio/local-images?id=../../x&ext=jpg'), false)
})

test('插入图片卡片接受本地图床地址', async () => {
  const { cardMarkdown } = await import('../client/editor-format.js')
  const url = `wechat-studio/local-images?id=${'a'.repeat(64)}&ext=jpg`
  assert.equal(cardMarkdown('image', '图注', url), `![图注](<${url}>)`)
  assert.equal(
    cardMarkdown('gallery', '图集', [{ src: url, caption: '一' }, { src: url, caption: '二' }]).includes(url),
    true,
  )
})

test('本地图床正文图参与小红书派生选图，不被悄悄丢掉', async () => {
  const { extractArticleImages } = await import('../src/derive.js')
  const url = `wechat-studio/local-images?id=${'b'.repeat(64)}&ext=png`
  const images = extractArticleImages({
    id: 'a1', title: '标题',
    blocks: [{ id: 'b1', text: `正文\n\n![本地配图](${url})\n\n![远程图](https://example.com/x.jpg)` }],
  })
  assert.deepEqual(images.map(i => i.url), [url, 'https://example.com/x.jpg'])
  assert.equal(images[0].caption, '本地配图')
})

test('Obsidian 配图引用可识别并按文件名替换', async () => {
  const { localImageRefs, replaceLocalImageRefs } = await import('../src/markdown-images.js')
  const md = '正文\n\n![[配图1-六科总览.jpg]]\n\n![图](配图/配图2.jpg)\n\n![网](https://x.com/a.jpg)'
  assert.deepEqual(localImageRefs(md).map(r => r.name), ['配图1-六科总览.jpg', '配图2.jpg'])
  const out = replaceLocalImageRefs(md, new Map([['配图1-六科总览.jpg', 'wechat-studio/local-images?id=a&ext=jpg']]))
  assert.ok(out.includes('![配图1-六科总览](<wechat-studio/local-images?id=a&ext=jpg>)'))
  assert.ok(out.includes('配图/配图2.jpg'))
})

test('图片行与正文无空行时单独成块', async () => {
  const { splitMarkdown, blockKind } = await import('../src/article.js')
  const md = '# 标题\n\n完整自测\n![配图2](<wechat-studio/local-images?id=a&ext=jpg>)\n![配图3](<wechat-studio/local-images?id=b&ext=jpg>)\n\n## 下一节'
  const { blocks } = splitMarkdown(md)
  assert.deepEqual(blocks.map(b => blockKind(b)), ['para', 'media', 'media', 'heading'])
})

test('同一张图相对路径与双链双引用只保留一处', async () => {
  const { replaceLocalImageRefs } = await import('../src/markdown-images.js')
  const md = '![章节练习](配图/配图2-章节练习.jpg)\n![[配图2-章节练习.jpg]]\n\n正文'
  const out = replaceLocalImageRefs(md, new Map([['配图2-章节练习.jpg', 'wechat-studio/local-images?id=x&ext=jpg']]))
  assert.equal(out.match(/local-images/g).length, 1)
  assert.ok(out.includes('![章节练习]'))
})
