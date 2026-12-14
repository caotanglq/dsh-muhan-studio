// 个人写作准则纯模型：按题材匹配、暂停/待复核过滤与按稿隐藏键（零 Node 依赖，前后端共用）。

export function dismissalKey(draftId, principleId) {
  if (![draftId, principleId].every(x => typeof x === 'string' && x.trim())) {
    throw new TypeError('缺少稿件或准则标识')
  }
  return JSON.stringify([draftId.trim(), principleId.trim()])
}

export function normalizePrincipleInput({ name, scope, action, exception = '', evidenceIds = [] } = {}) {
  const cleanName = typeof name === 'string' ? name.trim() : ''
  const cleanScope = typeof scope === 'string' ? scope.normalize('NFKC').trim().replace(/\s+/g, ' ') : ''
  const cleanAction = typeof action === 'string' ? action.trim() : ''
  const cleanException = typeof exception === 'string' ? exception.trim() : ''
  if (!cleanName || cleanName.length > 60) throw new TypeError('请填写 60 字以内的准则名称')
  if (!cleanScope || cleanScope.length > 40) throw new TypeError('请指定 40 字以内的适用题材场景')
  if (!cleanAction || cleanAction.length > 300) throw new TypeError('请填写 300 字以内的具体做法')
  if (cleanException.length > 300) throw new TypeError('例外说明不能超过 300 字')
  const cleanEvidenceIds = Array.isArray(evidenceIds)
    ? [...new Set(evidenceIds.map(id => (typeof id === 'string' ? id.trim() : '')).filter(Boolean))].slice(0, 30)
    : []
  return {
    name: cleanName,
    scope: cleanScope,
    action: cleanAction,
    exception: cleanException,
    evidenceIds: cleanEvidenceIds,
  }
}

export function activePrinciples(items, scope, hidden = new Set()) {
  const blocked = hidden instanceof Set ? hidden : new Set(hidden ?? [])
  const cleanScope = typeof scope === 'string' ? scope.normalize('NFKC').trim().replace(/\s+/g, ' ') : ''
  if (!cleanScope) return []
  return (Array.isArray(items) ? items : []).filter(
    p => p && p.enabled === true && p.scope === cleanScope && !p.needsReview && !blocked.has(p.id),
  )
}

export const PRINCIPLES_SECTION_HEAD = '## 个人写作准则'

export function canApply(expectedHash, currentHash, confirmed) {
  return confirmed === true && typeof expectedHash === 'string' && expectedHash.length > 0 && expectedHash === currentHash
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function sanitizeInlineText(value) {
  return String(value ?? '')
    .replace(/<!--|-->/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/^#+\s*/, '')
    .trim()
}

export function validPrincipleId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id.trim()) ? id.trim() : ''
}

export function renderPrincipleBlock(principle) {
  const id = validPrincipleId(principle?.id)
  if (!id) throw new TypeError('无效的准则标识')
  const name = sanitizeInlineText(principle.name)
  const scope = sanitizeInlineText(principle.scope)
  const action = sanitizeInlineText(principle.action)
  const exception = sanitizeInlineText(principle.exception)
  const revision = Number.isInteger(principle.revision) ? principle.revision : 0
  if (!name || !scope || !action) throw new TypeError('准则内容不完整，无法生成托管指令段')
  const lines = [
    `<!-- ws-principle:start:${id} -->`,
    `### ${name}（适用：${scope}）`,
    `- 做法：${action}`,
    ...(exception ? [`- 例外：${exception}`] : []),
    `- 准则版本：v${revision}`,
    `<!-- ws-principle:end:${id} -->`,
  ]
  return lines.join('\n')
}

function findPrinciplesSectionRange(lines) {
  const start = lines.findIndex(line => /^## 个人写作准则\s*$/.test(line))
  if (start === -1) return null
  let end = lines.length
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i])) { end = i; break }
  }
  return { start, end }
}

export function extractPrinciplesSection(base) {
  const lines = String(base ?? '').replace(/\r\n?/g, '\n').split('\n')
  const range = findPrinciplesSectionRange(lines)
  if (!range) return null
  return lines.slice(range.start, range.end).join('\n').trimEnd()
}

export function replacePrinciplesSection(base, section) {
  const normalized = String(base ?? '').replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  const range = findPrinciplesSectionRange(lines)

  if (!section || !String(section).trim()) {
    if (!range) return normalized
    const before = lines.slice(0, range.start)
    const after = lines.slice(range.end)
    if (after.length === 0) {
      // 仅移除段前一个空行分隔符，保留段外原貌与末尾换行
      if (before.length && before[before.length - 1] === '') before.pop()
      return before.length ? `${before.join('\n')}\n` : ''
    }
    return [...before, ...after].join('\n')
  }

  const cleanSection = String(section).replace(/\r\n?/g, '\n').trimEnd()
  if (!range) {
    if (!normalized) return `${cleanSection}\n`
    const sep = normalized.endsWith('\n\n') ? '' : normalized.endsWith('\n') ? '\n' : '\n\n'
    return `${normalized}${sep}${cleanSection}\n`
  }

  const before = lines.slice(0, range.start)
  const after = lines.slice(range.end)
  const sectionLines = cleanSection.split('\n')
  if (after.length === 0) {
    return `${[...before, ...sectionLines].join('\n')}\n`
  }
  return [...before, ...sectionLines, '', ...after].join('\n')
}

export function extractPrincipleBlock(base, principleId) {
  const id = validPrincipleId(principleId)
  if (!id) return null
  const normalized = String(base ?? '').replace(/\r\n?/g, '\n')
  const re = new RegExp(`<!-- ws-principle:start:${escapeRegExp(id)} -->[\\s\\S]*?<!-- ws-principle:end:${escapeRegExp(id)} -->`)
  const m = re.exec(normalized)
  return m ? m[0] : null
}

export function listAppliedPrincipleIds(base) {
  const normalized = String(base ?? '').replace(/\r\n?/g, '\n')
  const ids = []
  const seen = new Set()
  for (const m of normalized.matchAll(/<!-- ws-principle:start:([a-zA-Z0-9_-]{1,80}) -->[\s\S]*?<!-- ws-principle:end:\1 -->/g)) {
    if (!seen.has(m[1])) {
      seen.add(m[1])
      ids.push(m[1])
    }
  }
  return ids
}

export function upsertPrincipleBlock(base, principle) {
  const block = renderPrincipleBlock(principle)
  const id = validPrincipleId(principle.id)
  const normalized = String(base ?? '').replace(/\r\n?/g, '\n')
  const existingRe = new RegExp(`<!-- ws-principle:start:${escapeRegExp(id)} -->[\\s\\S]*?<!-- ws-principle:end:${escapeRegExp(id)} -->`)
  const match = existingRe.exec(normalized)
  if (match) {
    // 仅原位替换该准则托管段，绝不改动段外任何字符或空行
    return `${normalized.slice(0, match.index)}${block}${normalized.slice(match.index + match[0].length)}`
  }
  const existingSection = extractPrinciplesSection(normalized)
  if (existingSection) {
    const updatedSection = `${existingSection.trimEnd()}\n\n${block}`
    return replacePrinciplesSection(normalized, updatedSection)
  }
  const freshSection = `${PRINCIPLES_SECTION_HEAD}\n\n> 以下由作者明确确认写入的个人写作准则，按准则 ID 独立管理与撤回。\n\n${block}`
  return replacePrinciplesSection(normalized, freshSection)
}

export function removePrincipleBlock(base, principleId) {
  const id = validPrincipleId(principleId)
  if (!id) throw new TypeError('无效的准则标识')
  const normalized = String(base ?? '').replace(/\r\n?/g, '\n')
  const existingRe = new RegExp(`<!-- ws-principle:start:${escapeRegExp(id)} -->[\\s\\S]*?<!-- ws-principle:end:${escapeRegExp(id)} -->`)
  const match = existingRe.exec(normalized)
  if (!match) return normalized
  const start = match.index
  const end = start + match[0].length
  const prefix = normalized.slice(0, start)
  const suffix = normalized.slice(end)
  let stripped
  if (prefix.endsWith('\n\n')) {
    stripped = prefix.slice(0, -2) + suffix
  } else if (suffix.startsWith('\n\n')) {
    stripped = prefix + suffix.slice(2)
  } else if (prefix.endsWith('\n')) {
    stripped = prefix.slice(0, -1) + suffix
  } else if (suffix.startsWith('\n')) {
    stripped = prefix + suffix.slice(1)
  } else {
    stripped = prefix + suffix
  }
  const section = extractPrinciplesSection(stripped)
  if (section) {
    // 若 ## 个人写作准则 节内已无任何准则段或作者手写内容，则一并清理空标题与默认提示行
    const bodyLines = section
      .split('\n')
      .slice(1)
      .map(l => l.trim())
      .filter(l => l && l !== '> 以下由作者明确确认写入的个人写作准则，按准则 ID 独立管理与撤回。')
    if (bodyLines.length === 0) {
      return replacePrinciplesSection(stripped, null)
    }
  }
  return stripped
}
