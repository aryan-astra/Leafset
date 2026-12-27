import { unzipSync, zipSync, strToU8 } from 'fflate'
import { safePath, type Files } from './project.ts'
const max = 48 * 1024 * 1024
const limit = 500
const ignored =
  /(^|\/)(?:__MACOSX|\.git|\.gitignore|\.gitattributes|\.latexmkrc|\.overleaf|\.DS_Store|\.idea|\.vscode|node_modules)(\/|$)|\.(?:aux|log|toc|synctex\.gz|fls|fdb_latexmk)$/i
const editable = /\.(tex|bib|bbl|txt|cls|sty|bst|ltx|cfg|clo|tikz|md|csv|def|dtx|dat|bbx|cbx|latex)$/i
export function pack(files: Files, deterministic = false) {
  const entries = Object.entries(files)
  if (deterministic) entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return zipSync(
    Object.fromEntries(
      entries.map(([k, v]) => [safePath(k), typeof v === 'string' ? strToU8(v) : v]),
    ),
    // ZIP timestamps use local wall time. Keep identical backups stable across time zones.
    { level: 5, mtime: deterministic ? new Date(1980, 0, 1) : undefined },
  )
}
// One ordinary source ZIP per project. A numbered prefix disambiguates
// same-name projects even on case-insensitive filesystems.
export function packProjects(projects: { name: string; files: Files }[]) {
  const entries = projects.map(({ name, files }, i) => {
    const label = Array.from(name.replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, '-'))
      .slice(0, 56)
      .join('')
    return [String(i + 1).padStart(2, '0') + ' - ' + label + '.zip', pack(files)]
  })
  return zipSync(Object.fromEntries(entries), { level: 0 })
}
export function unpack(bytes: Uint8Array) {
  let count = 0,
    total = 0
  if (bytes.length > max) throw Error('Choose an archive under 48 MB.')
  const result = unzipSync(bytes, {
    filter(entry) {
      if (++count > limit || (total += entry.originalSize) > max)
        throw Error('Import limit is 500 files and 48 MB uncompressed.')
      if (entry.name.endsWith('/') || ignored.test(entry.name)) return false
      safePath(entry.name)
      return true
    },
  })
  return decode(Object.entries(result))
}
export function decode(entries: [string, Uint8Array][]) {
  const out: Files = {}
  let size = 0
  const paths = new Set<string>()
  for (const [raw, bytes] of entries) {
    if (ignored.test(raw)) continue
    const path = safePath(raw)
    if (paths.has(path.toLowerCase())) throw Error('Duplicate file: ' + path)
    paths.add(path.toLowerCase())
    if ((size += bytes.length) > max || paths.size > limit)
      throw Error('This import exceeds 48 MB or 500 files.')
    let body: string | Uint8Array = bytes
    if (editable.test(path)) {
      try {
        body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
      } catch {
        if (/\.tex$/i.test(path)) throw Error('Save ' + path + ' in UTF-8 before importing.')
      }
    }
    out[path] = body
  }
  if (!paths.size) throw Error('No project files found.')
  return out
}
export async function readImport(list: File[], folder = false) {
  if (!list.length) throw Error('Select files to import.')
  if (list.length > limit || list.reduce((n, f) => n + f.size, 0) > max)
    throw Error('Choose up to 500 files and 48 MB.')
  if (list.length === 1 && /\.zip$/i.test(list[0].name))
    return unpack(new Uint8Array(await list[0].arrayBuffer()))
  return decode(
    await Promise.all(
      list.map(
        async (f) =>
          [
            folder ? f.webkitRelativePath.split('/').slice(1).join('/') : f.name,
            new Uint8Array(await f.arrayBuffer()),
          ] as [string, Uint8Array],
      ),
    ),
  )
}
export function flattenRoot(files: Files) {
  let items = Object.entries(files)
  while (
    items.length &&
    items.every(([p]) => p.includes('/') && p.split('/')[0] === items[0][0].split('/')[0])
  )
    items = items.map(([p, v]) => [p.slice(p.indexOf('/') + 1), v])
  return Object.fromEntries(items)
}
