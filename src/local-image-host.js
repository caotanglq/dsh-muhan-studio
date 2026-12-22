// 本地图床模式：图片存本机数据目录，不用注册任何第三方图床。
// 正文里记相对地址 wechat-studio/local-images?id=<sha256>&ext=<ext>，
// 界面预览由 Host 直接供图；推送草稿箱时再上传到公众号图床替换。
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { MAX_LOCAL_IMAGE, detectImageFormat } from './cloudinary.js'
import { parseLocalImageUrl } from './local-image-url.js'

export { isLocalImageUrl, parseLocalImageUrl } from './local-image-url.js'

const fail = (message, status = 502) => Object.assign(new Error(message), { status })
const EXT_MIME = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }

export const LOCAL_IMAGE_DIR = 'local-images'

export function localImageUrl(id, ext) {
  return `wechat-studio/local-images?${new URLSearchParams({ id, ext })}`
}


function requireRoot(config) {
  if (!config?.root) throw fail('本地图床缺少数据目录，无法保存图片。', 400)
  return config.root
}

async function saveLocalImage(root, image) {
  if (!Buffer.isBuffer(image) || image.length > MAX_LOCAL_IMAGE) {
    throw fail('本地图片不能超过 10 MB。', 400)
  }
  const format = detectImageFormat(image)
  if (!format) throw fail('请选择 PNG、JPEG、GIF 或 WebP 图片。', 400)
  const id = createHash('sha256').update(image).digest('hex')
  const dir = join(root, LOCAL_IMAGE_DIR)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, `${id}.${format.ext}`), image)
  return localImageUrl(id, format.ext)
}

export async function uploadLocalImage(image, config, fetchImpl = fetch, scope = {}) {
  return saveLocalImage(requireRoot(config), image)
}

export async function uploadInlineImage(image, config, { articleId, assetId } = {}, fetchImpl = fetch) {
  if (!Buffer.isBuffer(image) || image.toString('hex', 0, 8) !== '89504e470d0a1a0a') {
    throw fail('本机插图文件无效，请重新生成后再试。', 400)
  }
  return saveLocalImage(requireRoot(config), image)
}

export async function transferFeishuImages(urls, config, progress, fetchImpl = fetch, scope = {}) {
  const root = requireRoot(config)
  let next = 0
  const failures = []
  async function worker() {
    while (next < urls.length) {
      const index = next++
      const url = urls[index]
      let result
      try {
        const res = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        result = await saveLocalImage(root, Buffer.from(await res.arrayBuffer()))
      } catch (error) {
        failures.push({ index, detail: error.message || '下载飞书图片失败或超时，请重试。' })
      }
      progress(url, result)
    }
  }
  await Promise.all(Array.from({ length: Math.min(urls.length, 4) }, worker))
  const first = failures.sort((a, b) => a.index - b.index)[0]
  return first ? `第 ${first.index + 1} 张飞书图片转存失败：${first.detail}` : null
}

export async function readLocalImage(root, id, ext) {
  const cleanId = String(id ?? '').toLowerCase()
  const cleanExt = String(ext ?? '').toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(cleanId) || !Object.hasOwn(EXT_MIME, cleanExt)) {
    throw fail('本地图片不存在。', 404)
  }
  try {
    const buffer = await readFile(join(root, LOCAL_IMAGE_DIR, `${cleanId}.${cleanExt}`))
    return { buffer, mimeType: EXT_MIME[cleanExt] }
  } catch {
    throw fail('本地图片不存在。', 404)
  }
}

/** 草稿推送时把本地图床地址解析回图片字节；不是本地地址返回 null。 */
export async function resolveLocalImageBuffer(root, url) {
  const parsed = parseLocalImageUrl(url)
  if (!parsed || !root) return null
  try {
    return (await readLocalImage(root, parsed.id, parsed.ext)).buffer
  } catch {
    return null
  }
}
