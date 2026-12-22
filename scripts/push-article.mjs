// 一键把一篇文章推送到公众号草稿箱（本地运行，凭证只存本机配置文件）。
// 用法：node scripts/push-article.mjs <文章.md> <封面.jpg> [阅读原文链接]
// 配置：同目录上一级或当前目录的 公众号配置.txt，格式 AppID= / AppSecret= / 作者=
import { readFile, writeFile, access } from 'node:fs/promises'
import { dirname, join, resolve, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { fetchAccessToken, uploadContentImage, verifyCredentials } from '../src/wechat.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const [mdArg, coverArg, sourceUrl = ''] = process.argv.slice(2)
if (!mdArg || !coverArg) {
  console.error('用法：node scripts/push-article.mjs <文章.md> <封面.jpg> [阅读原文链接]')
  process.exit(1)
}
const mdPath = resolve(mdArg)
const coverPath = resolve(coverArg)

async function findConfig() {
  for (const dir of [process.cwd(), root, dirname(mdPath)]) {
    const p = join(dir, '公众号配置.txt')
    try { await access(p); return p } catch {}
  }
  return join(process.cwd(), '公众号配置.txt')
}

const configPath = await findConfig()
let configText = ''
try { configText = await readFile(configPath, 'utf8') } catch {}
const config = {}
for (const line of configText.split(/\r?\n/)) {
  const m = line.match(/^\s*([^=#]+?)\s*=\s*(.*?)\s*$/)
  if (m) config[m[1].trim()] = m[2].trim()
}
const appId = config.AppID || ''
const appSecret = config.AppSecret || ''
const author = config['作者'] || ''
const placeholder = v => !v || v.includes('填') || v.includes('你的')
if (placeholder(appId) || placeholder(appSecret)) {
  if (!configText) {
    await writeFile(configPath, [
      '# 公众号配置：把等号后面换成你自己的，保存后重新运行推送',
      '# AppID 和 AppSecret 在微信开发者平台 developers.weixin.qq.com/platform',
      '# 「我的业务 → 公众号/服务号 → 基础信息 → 开发密钥」里看',
      'AppID=在这里填你的AppID',
      'AppSecret=在这里填你的AppSecret',
      '作者=在这里填作者名（8个字以内）',
      '',
    ].join('\r\n'), 'utf8')
  }
  console.log(`还没填公众号凭证。已打开配置文件：${configPath}`)
  console.log('把 AppID、AppSecret、作者名填好保存，再重新双击推送脚本。')
  if (process.platform === 'win32') spawn('notepad', [configPath], { detached: true, stdio: 'ignore' }).unref()
  process.exit(2)
}

console.log('第 1 步：校验公众号凭证和 IP 白名单…')
let nickname = ''
try {
  ;({ nickname } = await verifyCredentials(appId, appSecret))
} catch (err) {
  console.error('校验没通过：' + err.message)
  process.exit(1)
}
console.log(`凭证没问题${nickname ? `，公众号是「${nickname}」` : ''}。`)

console.log('第 2 步：上传正文配图到公众号图床…')
const token = await fetchAccessToken(appId, appSecret)
let markdown = await readFile(mdPath, 'utf8')
const mdDir = dirname(mdPath)
const imageRefs = [...markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)]
  .map(m => m[1])
  .filter(u => !/^https?:\/\//.test(u))
for (const ref of [...new Set(imageRefs)]) {
  const file = resolve(mdDir, decodeURIComponent(ref))
  const buffer = await readFile(file)
  const mime = extname(file).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg'
  const url = await uploadContentImage(token, buffer, mime)
  markdown = markdown.split(`(${ref})`).join(`(${url})`)
  console.log(`  已上传 ${ref}`)
}
const tmpMd = join(mdDir, '.推送临时稿.md')
await writeFile(tmpMd, markdown, 'utf8')

console.log('第 3 步：排版并推送到草稿箱…')
const args = [
  join(root, 'bin/wechat-studio.js'), 'draft', 'push', tmpMd,
  '--cover', coverPath,
  ...(author && !placeholder(author) ? ['--author', author] : []),
  ...(sourceUrl ? ['--source-url', sourceUrl] : []),
]
const run = spawnSync(process.execPath, args, {
  stdio: 'inherit',
  env: { ...process.env, WECHAT_APP_ID: appId, WECHAT_APP_SECRET: appSecret },
})
if (run.status !== 0) {
  console.error('推送失败，上面是具体原因。临时稿保留在：' + tmpMd)
  process.exit(run.status ?? 1)
}
console.log('')
console.log('推送成功。去公众号后台「草稿箱」打开这篇，检查封面和排版，没问题点发布。')
console.log('阅读原文链接已经带上了，发布前确认一眼。')
