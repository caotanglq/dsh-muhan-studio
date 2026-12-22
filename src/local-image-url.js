// 本地图床地址的纯判断逻辑（无 Node 依赖，客户端与服务端共用）。
const EXT = new Set(['png', 'jpg', 'gif', 'webp'])

export function parseLocalImageUrl(url) {
  const match = String(url ?? '').trim().match(/^\/?wechat-studio\/local-images\?(.+)$/)
  if (!match) return null
  const params = new URLSearchParams(match[1].replace(/&amp;/g, '&'))
  const id = (params.get('id') ?? '').toLowerCase()
  const ext = (params.get('ext') ?? '').toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(id) || !EXT.has(ext)) return null
  return { id, ext }
}

export function isLocalImageUrl(url) {
  return parseLocalImageUrl(url) !== null
}
