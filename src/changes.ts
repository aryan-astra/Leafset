import { type Files, indexFiles } from './project.ts'
import { deviceRequest } from './device.ts'
import { hosted } from './hosted.ts'
import { browserKey, browserRequest } from './browserKeys.ts'
export type Edit = { before: string; after: string }
export type Review = { note: string; edits: Edit[]; action?: unknown }
// Plain prose is safe to display in a conversation, never to execute.
export function parseAnswer(text: string, target: string): Review {
  const reply = text?.trim()
  if (reply && !/^(?:[{[]|```(?:json)?\s*[{[])/i.test(reply)) return { note: reply, edits: [] }
  return parseReview(text, target)
}

export function parseReview(text: string, target: string): Review {
  let obj
  try {
    obj = JSON.parse(
      text
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, ''),
    )
  } catch {
    throw Error('The model did not return a complete review. Your source is unchanged.')
  }
  if (typeof obj?.note !== 'string' || !Array.isArray(obj.edits) || obj.edits.length > 80)
    throw Error('Unexpected response. No edits applied.')
  const spans: [number, number][] = []
  const windows = target.includes('\r\n') && !/(?:^|[^\r])\n/.test(target)
  const eol = (s: string) => (windows ? s.replace(/\r?\n/g, '\r\n') : s)
  for (const e of obj.edits) {
    if (
      !e ||
      typeof e.before !== 'string' ||
      (!e.before.trim() && !(target === '' && e.before === '' && obj.edits.length === 1)) ||
      typeof e.after !== 'string' ||
      eol(e.before) === eol(e.after)
    )
      throw Error('Invalid replacement. No edits applied.')
    e.before = eol(e.before)
    e.after = eol(e.after)
    const start = target.indexOf(e.before),
      end = start + e.before.length
    if (
      start < 0 ||
      target.lastIndexOf(e.before) !== start ||
      spans.some(([a, b]) => start < b && end > a)
    )
      throw Error('The change did not match one unique passage. Select a smaller section.')
    spans.push([start, end])
  }
  return {
    note: obj.note,
    edits: obj.edits,
    ...(obj.action === undefined ? {} : { action: obj.action }),
  }
}
export function apply(target: string, edits: Edit[]) {
  const order = edits.map((e) => ({ ...e, at: target.indexOf(e.before) })).sort((a, b) => b.at - a.at)
  for (const e of order) target = target.slice(0, e.at) + e.after + target.slice(e.at + e.before.length)
  return target
}
// Match complete expressions and commands before individual TeX control symbols.
// A new comment or grouping boundary can change output even if the PDF builds.
const protectedTokens = new RegExp(
  [
    /\\begin\{((?:equation|align|alignat|flalign|gather|multline|eqnarray)\*?|math|displaymath)\}[\s\S]*?\\end\{\1\}/,
    /\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]*?\$\$|\$[^$]+\$/,
    /\\hyperref\s*\[[^\]]*\]/,
    /\\(?:\w*cite\w*|label|ref|eqref|includegraphics|input|include|bibliography|usepackage|documentclass|begin|end|href|url|nolinkurl|hyperlink|hypertarget)\*?\s*(?:\[[^\]]*\]\s*)*\{[^}]*\}/,
    /\\[a-zA-Z@]+|\\.|%[^\r\n]*|[\\{}$&#_^~]|\r?\n[ \t]*\r?\n/,
    /[+−-]?\d+(?:[.,]\d+)*/,
  ]
    .map((pattern) => pattern.source)
    .join('|'),
  'g',
)
export function caution(edits: Edit[]) {
  const check = (text: string) => JSON.stringify(text.match(protectedTokens) ?? [])
  return edits.some((e) => check(e.before) !== check(e.after))
}
// Rewording should leave structural tokens and paragraph boundaries intact.
export function checkProse(before: string, after: string) {
  const shape = (s: string) =>
    s
      .replace(/\r\n?/g, '\n')
      .split(/\n[ \t]*\n/)
      .map(
        (p) =>
          p.match(
            /\\(?:\w*cite\w*|label|ref|eqref|includegraphics|input|include|url|href|begin|end)\*?(?:\[[^\]]*\])*\{[^}]*\}|\\[a-zA-Z@]+|\\\\|\\[%&#]|\d+(?:[.,]\d+)*|[{}%&#]/g,
          ) ?? [],
      )
  if (caution([{ before, after }]) || JSON.stringify(shape(before)) !== JSON.stringify(shape(after)))
    throw Error('The revision changed protected LaTeX, numbers or paragraph breaks. No edits applied.')
}
// TeX can produce a PDF with [?] for an unknown citation. Check before building.
export function checkReferences(base: Files, candidate: Files) {
  const original = indexFiles(base)
  const next = indexFiles(candidate)
  if (
    next.missing.some((k) => !original.missing.includes(k)) ||
    next.duplicates.some((k) => !original.duplicates.includes(k))
  ) {
    throw Error(
      'The suggested edit introduced an unresolved or duplicated citation. Check the bibliography.',
    )
  }
}
const common = new Set(
  'this that would should your have these where will them only does what which from into with about could there their here using when than then more make edit please text paper document section begin latex explain write improve'.split(
    ' ',
  ),
)
function terms(s: string) {
  return new Set(
    (s.toLowerCase().match(/[\p{L}\p{N}_:-]{3,}/gu) || []).filter((w) => !common.has(w)).slice(0, 90),
  )
}
export function rankFor(question: string, target = '') {
  const primary = terms(question),
    secondary = terms(target.slice(0, 1100))
  return (part: string) => {
    let count = 0
    for (const w of terms(part)) count += primary.has(w) ? 6 : secondary.has(w) ? 1 : 0
    return count
  }
}
// Keep the original order of the most relevant passages. Always disclose sampling.
export function passages(text: string, question: string, limit = 12000) {
  if (text.length <= limit) return text
  const score = rankFor(question)
  const sections = []
  let page = ''
  for (const part of text.split(/(?=\[Page \d+\]\n)/)) {
    page = part.match(/^\[Page \d+\]\n/)?.[0] || ''
    const body = part.slice(page.length)
    for (let start = 0; start < body.length; start += 1100) {
      const excerpt = page + body.slice(start, start + 1100)
      sections.push({ excerpt, at: sections.length, score: score(excerpt) })
    }
  }
  const order = sections.sort((a, b) => b.score - a.score || a.at - b.at)
  const keep = new Set([
    0,
    order.length - 1,
    ...order.slice(0, Math.max(1, Math.floor(limit / 1140) - 2)).map((e) => e.at),
  ])
  return order
    .filter((e) => keep.has(e.at))
    .sort((a, b) => a.at - b.at)
    .map((e) => e.excerpt)
    .join('\n[…]\n')
    .slice(0, limit)
}
export function contextFor(files: Files, file: string, prompt: string, target: string, offset?: number) {
  const { outline, cites } = indexFiles(files)
  const source = String(files[file] ?? '')
  const start = offset ?? source.indexOf(target)
  const surrounding =
    start < 0
      ? undefined
      : {
          before: source.slice(Math.max(0, start - 560), start),
          after: source.slice(start + target.length, start + target.length + 560),
        }
  const score = rankFor(prompt, target)
  const pieces: { path: string; item: string; rank: number }[] = []
  const links = new Set(
    Array.from(target.matchAll(/\\(?:input|include)\{([^}]+)\}/g), (m) => m[1].replace(/\.tex$/i, '')),
  )
  // A named file may have no words in common with the question. Search it first
  // so it still gets considered in projects with hundreds of matching passages.
  const query = prompt.normalize('NFC').toLowerCase()
  const named = new Set(
    Object.keys(files).filter((path) => {
      const name = path.toLowerCase()
      for (let at = query.indexOf(name); at >= 0 && name; at = query.indexOf(name, at + name.length)) {
        if (
          !/[\p{L}\p{N}_./-]/u.test(query[at - 1] ?? '') &&
          !/^(?:[\p{L}\p{N}_/-]|\.[\p{L}\p{N}])/u.test(query.slice(at + name.length))
        )
          return true
      }
      return false
    }),
  )
  const seen = new Set<string>()
  for (const path of new Set([...named, ...Object.keys(files)])) {
    const text = files[path]
    if (typeof text !== 'string' || !/\.(tex|sty|txt|md|cls)$/i.test(path)) continue
    if (path === file && source === target) continue
    const linked = links.has(path.replace(/\.tex$/i, ''))
    let i = 0
    for (const block of text.split(/\n\s*\n/)) {
      const item = block.trim().slice(0, 800)
      if (!item || seen.has(item) || target.includes(item)) continue
      const rank =
        score(item) + (named.has(path) ? (i === 0 ? 36 : 12) : 0) + (linked && i === 0 ? 4 : 0)
      i++
      if (!rank) continue
      seen.add(item)
      pieces.push({ path, item, rank })
      if (pieces.length >= 500) break
    }
    if (pieces.length >= 500) break
  }
  const best = pieces.sort((a, b) => b.rank - a.rank).slice(0, 4)
  return {
    surrounding,
    files: [...new Set([file, ...best.map((p) => p.path)])],
    outline: outline.slice(0, 26).map((s) => [s.name.slice(0, 96), s.file, s.line]),
    citations: cites
      .filter(
        (c) =>
          c.key.length <= 160 &&
          (target.includes(c.key) || prompt.includes(c.key) || score(c.title) > 0),
      )
      .sort((a, b) => Number(target.includes(b.key)) - Number(target.includes(a.key)))
      .slice(0, 10)
      .map((c) => [c.key, c.title.slice(0, 160)]),
    excerpts: best.map((e) => e.path + ': ' + e.item),
  }
}
export async function api(route: string, body: unknown = {}, signal?: AbortSignal) {
  if (hosted && body && typeof body === 'object' && 'credential' in body && browserKey(body.credential))
    return browserRequest(route, body, signal)
  if (hosted && route !== 'literature') return deviceRequest(route, body, signal)
  if (import.meta.env?.DEV && (await import('./mode')).demo)
    return (await import('./demo')).simulate(route, body)
  const res = await fetch('/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: ['agent-stop', 'forget', 'cloud-forget', 'stop-auth', 'cancel'].includes(route),
    signal,
  })
  const unavailable = hosted
    ? 'The literature search is unavailable. Try the catalog directly.'
    : 'Connections require the local Leafset server. You can still edit and build offline.'
  if (!res.headers.get('content-type')?.includes('application/json')) throw Error(unavailable)
  const data = await res.json()
  if (data.error) throw Error(data.error)
  if (!res.ok) throw Error(unavailable)
  return data
}
