export type Contents = string | Uint8Array
export type Files = Record<string, Contents>
export type Engine = 'pdfLaTeX' | 'XeLaTeX' | 'LuaLaTeX'
export type Snapshot = { files: Files; main: string; engine: Engine }
export type Project = Snapshot & {
  comments?: Record<string, import('./WritingRoom').Note[]>
  id: string
  name: string
  created: number
  updated: number
  revision: number
  preview?: { pdf: Blob; details: Blob }
  history: (Snapshot & { date: number; why: string })[]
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
  return [{ ...snapshot(p), date: Date.now(), why }, ...p.history].slice(0, 12)
}
export function safePath(input: string) {
  const path = input.normalize('NFC')
  if (
    path.length > 240 ||
    /[\x00-\x1f\\:*?"<>|]/.test(path) ||
    path
      .split('/')
      .some(
        (x) =>
          !x.trim() ||
          x.startsWith('.') ||
          x !== x.trim() ||
          ['__proto__', 'constructor', 'prototype'].includes(x),
      )
  )
    throw Error('Unsafe or hidden path: ' + input)
  if (/\.(exe|com|bat|cmd|ps1|js|mjs|vbs|sh|dll|htm[l]?|lnk|url|key|pem|pfx|env|wasm)$/i.test(path))
    throw Error('Unsupported file: ' + path)
  return path
}
export function mainCandidates(files: Files) {
  const tex = Object.keys(files).filter((p) => isTex(p) && typeof files[p] === 'string')
  const roots = tex.filter((p) => /^[ \t]*\\documentclass\b/m.test(textOf(files, p)))
  return (roots.length ? roots : tex).sort(
    (a, b) => Number(!/^main\.tex$/i.test(a)) - Number(!/^main\.tex$/i.test(b)),
  )
}
export type Citation = { key: string; title: string; source: string }
export function indexFiles(files: Files) {
  const outline: { name: string; file: string; line: number; level: number }[] = []
  const cites: Citation[] = []
  const used = new Set<string>()
  for (const [file, source] of Object.entries(files)) {
    if (typeof source !== 'string') continue
    if (/\.bib$/i.test(file))
      for (const [entry, key] of source.matchAll(
        /^\s*@(?!comment|string|preamble)\w+\s*[{(]\s*([^,\s]+),[^@]*/gim,
      )) {
        const field = (name: string) =>
          entry
            .match(new RegExp('\\b' + name + '\\s*=\\s*[{"]?([^}"\\n]+)', 'i'))?.[1]
            .replace(/[{},]+$/, '') || ''
        cites.push({
          key,
          title: [field('title'), field('author'), field('year')].filter(Boolean).join(' · '),
          source: file,
        })
      }
    if (!isTex(file)) continue
    source.split('\n').forEach((raw, i) => {
      const s = raw.replace(/(?<!\\)%.*/, '')
      for (const [, cmd, name] of s.matchAll(
        /\\(chapter|section|subsection|subsubsection|begin)\*?(?:\[[^\]]*\])?\{([^}]+)\}/g,
      )) {
        if (cmd !== 'begin' || name === 'abstract')
          outline.push({
            file,
            name: cmd === 'begin' ? 'Abstract' : name,
            line: i + 1,
            level: cmd.startsWith('sub') ? 1 : 0,
          })
      }
      for (const [, key] of s.matchAll(/\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}/g))
        cites.push({ key, title: 'Inline reference', source: file })
      for (const [, keys] of s.matchAll(
        /\\(?:cite\w*|parencite|textcite|autocite|nocite)\*?(?:\[[^\]]*\])*\{([^}]+)\}/g,
      ))
        for (const k of keys.split(',')) if (k.trim() !== '*') used.add(k.trim())
    })
  }
  const known = new Set(cites.map((c) => c.key))
  return {
    outline,
    cites,
    missing: [...used].filter((k) => !known.has(k)),
    duplicates: [...known].filter((k) => cites.filter((c) => c.key === k).length > 1),
  }
}
