export type Note = { id: string; author: string; line: number; quote: string; body: string }
export type Contents = string | Uint8Array
export type Files = Record<string, Contents>
export type Engine = 'pdfLaTeX' | 'XeLaTeX' | 'LuaLaTeX'
export type Snapshot = { files: Files; main: string; engine: Engine }
export type SharedState = { id: string; updates: Uint8Array[]; lastWriter: string; lastSync?: number }
export type Project = Snapshot & {
  shared?: SharedState
  comments?: Record<string, Note[]>
  id: string
  name: string
  created: number
  updated: number
  revision: number
  preview?: { pdf: Blob; details: Blob }
  history: (Snapshot & { date: number; why: string; comments?: Record<string, Note[]> })[]
}
export function project(name: string, files: Files, main: string): Project {
  const now = Date.now()
  const source = String(files[main])
  return {
    name: name.trim() || 'Untitled',
    files,
    main,
    created: now,
    updated: now,
    revision: 0,
    id: crypto.randomUUID(),
    history: [],
    engine: /program\s*=\s*lualatex/i.test(source)
      ? 'LuaLaTeX'
      : /fontspec|polyglossia|program\s*=\s*xelatex/i.test(source)
        ? 'XeLaTeX'
        : 'pdfLaTeX',
  }
}
export const isTex = (s: string) => /\.tex$/i.test(s)
export const textOf = (files: Files, key: string) => (typeof files[key] === 'string' ? files[key] : '')
export function snapshot({ files, main, engine }: Snapshot) {
  return { files, main, engine }
}
export function checkpoint(p: Project, why: string) {
  return [{ ...snapshot(p), comments: p.comments ?? {}, date: Date.now(), why }, ...p.history].slice(0, 12)
}
const deviceName = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$) *(?:\.|$)/i
export function safePath(input: string) {
  const path = input.normalize('NFC')
  if (
    path.length > 240 ||
    /[\p{Cc}\p{Cs}\p{Bidi_Control}\\:*?"<>|]/u.test(path) ||
    path
      .split('/')
      .some(
        (x) =>
          !x.trim() ||
          x.startsWith('.') ||
          x.endsWith('.') ||
          deviceName.test(x) ||
          x !== x.trim() ||
          ['__proto__', 'constructor', 'prototype'].includes(x),
      )
  )
    throw Error('Unsafe or hidden path: ' + input)
  if (/\.(exe|com|bat|cmd|ps1|js|mjs|vbs|sh|dll|htm[l]?|lnk|url|key|pem|pfx|env|wasm)$/i.test(path))
    throw Error('Unsupported file: ' + path)
  return path
}
export function assertProjectPaths(paths: string[]) {
  const files = new Set<string>()
  const folders = new Set<string>()
  for (const path of paths) {
    const key = safePath(path).toLowerCase()
    if (files.has(key)) throw Error('Duplicate file: ' + path)
    if (folders.has(key)) throw Error('A folder already uses this file name: ' + path)
    for (let i = key.indexOf('/'); i !== -1; i = key.indexOf('/', i + 1)) {
      const folder = key.slice(0, i)
      if (files.has(folder)) throw Error('A file already uses this folder name: ' + folder)
      folders.add(folder)
    }
    files.add(key)
  }
}
export function mainCandidates(files: Files) {
  const tex = Object.keys(files).filter((p) => isTex(p) && typeof files[p] === 'string')
  const roots = tex.filter((p) => /^\uFEFF?[ \t]*\\documentclass\b/m.test(textOf(files, p)))
  return (roots.length ? roots : tex).sort(
    (a, b) => Number(!/^main\.tex$/i.test(a)) - Number(!/^main\.tex$/i.test(b)),
  )
}
export type Citation = { key: string; title: string; source: string; identifiers?: string[] }
// These keys are inserted literally between the braces of a citation command.
function citationKey(key: string) {
  return key !== '*' && /^[^\s\x00-\x1f,\\{}%#$^~"&]+$/.test(key)
}

// Split only at the outer level. Titles and author names often contain commas,
// nested braces, multiple lines, or @ signs. Do not expand macros or run TeX.
function* bibEntries(text: string) {
  const header = /%[^\r\n]*|@([\w-]+)\s*([({])/g
  for (let match; (match = header.exec(text));) {
    if (!match[1]) continue
    const ignore = /^(comment|string|preamble)$/i.test(match[1])
    const close = match[2] === '{' ? '}' : ')'
    let start = header.lastIndex
    let depth = 0
    let quoted = false
    let key: string | undefined
    const fields = new Map<string, string>()
    let i = start
    for (; i < text.length; i++) {
      const ch = text[i]
      if (ch === '\\') i++
      else if (ch === '{') depth++
      else if (ch === '}' && depth) depth--
      else if (!depth && !ignore && ch === '"') quoted = !quoted
      else if (!depth && !quoted && !ignore && ch === '@' && key !== undefined) {
        // Resume at a new entry after a missing closing delimiter.
        i--
        break
      } else if (!depth && !quoted && (ch === ',' || ch === close)) {
        const part = text.slice(start, i).trim()
        if (key === undefined) key = part
        else {
          const field = /^(\w+)\s*=\s*([\s\S]+)$/.exec(part)
          if (field) {
            const value = field[2].replace(/^"|"$/g, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim()
            fields.set(field[1].toLowerCase(), value)
          }
        }
        start = i + 1
        if (ch === close) {
          if (!ignore && citationKey(key)) {
            const title = ['title', 'author', 'year']
              .map((field) => fields.get(field))
              .filter(Boolean)
              .join(' · ')
            const identifiers = ['doi', 'eprint', 'url', 'howpublished']
              .map((field) => fields.get(field) || '')
              .filter(Boolean)
              .map((id) =>
                id
                  .replace(/^(?:doi:|arxiv:|https?:\/\/(?:(?:dx\.)?doi\.org\/|arxiv\.org\/abs\/))\s*/i, '')
                  .replace(/\\_/g, '_')
                  .toLowerCase(),
              )
            yield { key, title, identifiers }
          }
          break
        }
      }
    }
    header.lastIndex = i + 1
  }
}
export function indexFiles(files: Files, main = 'main.tex') {
  const outline: { name: string; file: string; line: number; level: number }[] = []
  const sections = new Map<string, ((typeof outline)[number] | string)[]>()
  const cites: Citation[] = []
  const used = new Set<string>()
  for (const [file, source] of Object.entries(files)) {
    if (typeof source !== 'string') continue
    if (/\.bib$/i.test(file))
      for (const item of bibEntries(source)) cites.push({ ...item, source: file })
    if (!isTex(file)) continue
    const entries: ((typeof outline)[number] | string)[] = []
    sections.set(file, entries)
    source.split('\n').forEach((raw, i) => {
      const s = raw.replace(/(?<!\\)%.*/, '')
      for (const [, cmd, name] of s.matchAll(
        /\\(chapter|section|subsection|subsubsection|begin|input|include)\*?(?:\[[^\]]*\])?\{([^}]+)\}/g,
      )) {
        if (cmd === 'input' || cmd === 'include') {
          const path = name.trim().replace(/^\.\//, '')
          const key = isTex(path) ? path : path + '.tex'
          entries.push(Object.hasOwn(files, key) ? key : file.slice(0, file.lastIndexOf('/') + 1) + key)
        } else if (cmd !== 'begin' || name === 'abstract')
          entries.push({
            file,
            name: cmd === 'begin' ? 'Abstract' : name,
            line: i + 1,
            level: cmd === 'subsubsection' ? 2 : cmd === 'subsection' ? 1 : 0,
          })
      }
    })
    // Citation arguments may span lines. Consume escaped backslashes and percent
    // signs first so a line break cannot start a command or hide a following comment.
    const tex = source.replace(/\\\\|\\%|%[^\n]*/g, (token) => (token === '\\%' ? token : ' '))
    for (const [, rawKey] of tex.matchAll(/\\bibitem\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/g)) {
      const key = rawKey.trim()
      if (citationKey(key)) cites.push({ key, title: 'Inline reference', source: file })
    }
    for (const [, keys] of tex.matchAll(
      /\\(?:cite\w*|parencite|textcite|autocite|nocite)\*?\s*(?:\[[^\]]*\]\s*)*\{([^{}]+)\}/g,
    ))
      for (const k of keys.split(',')) if (k.trim() !== '*') used.add(k.trim())
  }
  // Resolve each file once, including cycles and orphaned project fragments.
  const visited = new Set<string>()
  function visit(path: string) {
    if (visited.has(path)) return
    visited.add(path)
    for (const item of sections.get(path) ?? []) {
      if (typeof item === 'string') visit(item)
      else outline.push(item)
    }
  }
  visit(main)
  for (const path of sections.keys()) visit(path)
  const known = new Set<string>()
  const repeated = new Set<string>()
  for (const { key } of cites) {
    if (known.has(key)) repeated.add(key)
    known.add(key)
  }
  return {
    outline,
    cites,
    missing: [...used].filter((k) => !known.has(k)),
    duplicates: [...known].filter((key) => repeated.has(key)),
  }
}
/** File values are immutable in the editor. Replaced binaries conservatively miss. */
export function sameSources(a: Snapshot, b: Snapshot) {
  if (a.main !== b.main || a.engine !== b.engine) return false
  if (a.files === b.files) return true
  const paths = Object.keys(a.files)
  return (
    paths.length === Object.keys(b.files).length &&
    paths.every((path) => a.files[path] === b.files[path])
  )
}
