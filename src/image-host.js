import * as cloudinary from './cloudinary.js'
import * as local from './local-image-host.js'
import * as r2 from './r2.js'

export { isLocalImageUrl, parseLocalImageUrl, readLocalImage, resolveLocalImageBuffer } from './local-image-host.js'

/**
 * 按设置选出当前图床。
 * - imageHost === 'local'：本地图床，图片存数据目录，不用注册第三方图床。
 * - imageHost === 'r2' / 'cloudinary' 且配置完整：用对应公网图床。
 * - 选了公网图床但没配完整、且知道数据目录：自动落到本地图床，零配置也能传图。
 * @param {object} settings
 * @param {string} [root] 数据目录，本地图床保存图片的位置。
 * @returns {{ kind: 'local'|'cloudinary'|'r2', config: object } | null}
 */
export function imageHost(settings, root = '') {
  if (settings?.imageHost === 'local') return root ? { kind: 'local', config: { root } } : null
  if (settings?.imageHost === 'r2') {
    if (r2.r2Ready(settings.r2)) return { kind: 'r2', config: settings.r2 }
    return root ? { kind: 'local', config: { root } } : null
  }
  const c = settings?.cloudinary
  if (c?.cloudName && c.apiKey && c.apiSecret) return { kind: 'cloudinary', config: c }
  return root ? { kind: 'local', config: { root } } : null
}

const mod = host => (host?.kind === 'r2' ? r2 : host?.kind === 'local' ? local : cloudinary)

export const uploadInlineImage = (image, host, ids, fetchImpl) => mod(host).uploadInlineImage(image, host?.config, ids, fetchImpl)
// scope.articleId 决定 R2 目录；Cloudinary 与本地图床忽略它
export const uploadLocalImage = (image, host, fetchImpl, scope) => mod(host).uploadLocalImage(image, host?.config, fetchImpl, scope)
export const transferFeishuImages = (urls, host, progress, fetchImpl, scope) => mod(host).transferFeishuImages(urls, host?.config, progress, fetchImpl, scope)
