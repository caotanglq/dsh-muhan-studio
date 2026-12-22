const feishuHost = 'internal-api-drive-stream.feishu.cn'
const feishuPath = '/space/api/box/stream/download/authcode/'

function isFeishuImage(value) {
  try {
    const url = new URL(value)
    return url.origin === `https://${feishuHost}` && !url.username && !url.password &&
      url.pathname === feishuPath && Boolean(url.searchParams.get('code'))
  } catch {
    return false
  }
}

function imageMatches(markdown) {
  // Keep code examples untouched; only replace inline Markdown image destinations.
  const pattern = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[\x60~]*[ \t]*\r?$|(?![\s\S]))|(`+)[^\n]*?\2|\\[^\n]|(!\[(?:\\.|[^\]\\])*\]\(<?)([^\s>)]+)(>?(?:[ \t]+"[^"\n]*")?\))/gm
  return [...markdown.matchAll(pattern)].filter(match => match[4])
}

export function markdownImageDestinations(text) {
  return imageMatches(String(text ?? '')).map(match => ({
    src: match[4],
    caption: match[3].slice(2, match[3].lastIndexOf('](')).replace(/\\([\\\[\]])/g, '$1'),
  }))
}

export function feishuImageUrls(blocks) {
  return [...new Set(blocks.flatMap(block => imageMatches(block.text).map(match => match[4]).filter(isFeishuImage)))]
}

export function replaceImageSources(markdown, replacements) {
  let out = ''
  let cursor = 0
  for (const match of imageMatches(markdown)) {
    if (!replacements.has(match[4])) continue
    const start = match.index + match[3].length
    out += markdown.slice(cursor, start) + replacements.get(match[4])
    cursor = start + match[4].length
  }
  return out + markdown.slice(cursor)
}

export function replaceFeishuImages(markdown, replacements) {
  return replaceImageSources(markdown, replacements)
}

export function countMarkdownImages(blocks) {
  return blocks.reduce((count, text) => count + imageMatches(text).length, 0)
}

const WIKILINK_EMBED_RE = /!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp)$/i

export function imageBasename(path) {
  const clean = String(path ?? '').trim().replace(/\\/g, '/')
  const name = clean.split('/').pop() ?? ''
  try { return decodeURIComponent(name) } catch { return name }
}

/** 正文里指向本地文件的图片引用：Obsidian 的 ![[配图.jpg]] 与相对路径 ![](配图/配图.jpg)。 */
export function localImageRefs(markdown) {
  const text = String(markdown ?? '')
  const refs = []
  for (const match of text.matchAll(WIKILINK_EMBED_RE)) {
    const name = imageBasename(match[1])
    if (IMAGE_EXT_RE.test(name)) refs.push({ raw: match[0], name })
  }
  for (const { src } of markdownImageDestinations(text)) {
    if (/^(https?:|data:|wechat-studio\/)/i.test(src)) continue
    const name = imageBasename(src)
    if (IMAGE_EXT_RE.test(name)) refs.push({ raw: src, name })
  }
  return refs
}

/** 用已上传图片的地址（按文件名小写匹配）替换本地引用；同一张图被引用多次（如相对路径 + Obsidian 双链）只保留第一处。 */
export function replaceLocalImageRefs(markdown, urlByName) {
  const seen = new Set()
  const claim = name => {
    const key = name.toLowerCase()
    if (!urlByName.has(key) || seen.has(key)) return false
    seen.add(key)
    return true
  }
  const relativeNames = new Set(markdownImageDestinations(String(markdown ?? ''))
    .filter(({ src }) => !/^(https?:|data:|wechat-studio\/)/i.test(src))
    .map(({ src }) => imageBasename(src).toLowerCase()))
  let out = String(markdown ?? '').replace(WIKILINK_EMBED_RE, (raw, target) => {
    if (relativeNames.has(imageBasename(target).toLowerCase())) return ''
    const name = imageBasename(target)
    if (!urlByName.has(name.toLowerCase())) return raw
    return claim(name) ? `![${name.replace(IMAGE_EXT_RE, '')}](<${urlByName.get(name.toLowerCase())}>)` : ''
  })
  const replacements = new Map()
  const removals = []
  for (const { src } of markdownImageDestinations(out)) {
    if (/^(https?:|data:|wechat-studio\/)/i.test(src)) continue
    const name = imageBasename(src)
    if (!urlByName.has(name.toLowerCase())) continue
    if (claim(name)) replacements.set(src, urlByName.get(name.toLowerCase()))
    else removals.push(src)
  }
  out = replaceImageSources(out, replacements)
  for (const src of removals) {
    const escaped = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`^[^\\n]*!\\[[^\\]]*\\]\\(<?${escaped}>?(?:\\s+"[^"]*")?\\)[^\\n]*\\n?`, 'gm'), '')
  }
  return out.replace(/\n{3,}/g, '\n\n')
}
