import { unzipSync, zipSync, strToU8 } from 'fflate'
import { assertProjectPaths, safePath, type Files } from './project.ts'
const max = 48 * 1024 * 1024
const limit = 500
const ignored =
  /(^|\/)(?:__MACOSX|\.git|\.gitignore|\.gitattributes|\.latexmkrc|\.overleaf|\.DS_Store|\.idea|\.vscode|node_modules)(\/|$)|\.(?:aux|log|toc|synctex\.gz|fls|fdb_latexmk)$/i
const editable = /\.(tex|bib|bbl|txt|cls|sty|bst|ltx|cfg|clo|tikz|md|csv|def|dtx|dat|bbx|cbx|latex)$/i
export const isEditablePath = (path: string) => editable.test(path)
const rootMarker = strToU8('Leafset source root')
export function pack(files: Files, deterministic = false) {
  assertProjectPaths(Object.keys(files))
  const entries = Object.entries(files)
  if (deterministic) entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const bytes = zipSync(
    Object.fromEntries(entries.map(([k, v]) => [safePath(k), typeof v === 'string' ? strToU8(v) : v])),
    // ZIP timestamps use local wall time. Keep identical backups stable across time zones.
    { level: 5, mtime: deterministic ? new Date(1980, 0, 1) : undefined },
  )
  if (!entries.length || entries.some(([path]) => !path.includes('/'))) return bytes
  // A project may intentionally keep every file under src/. Mark the ZIP root
  // with a standard archive comment so importing won't strip that directory.
  const marked = new Uint8Array(bytes.length + rootMarker.length)
  marked.set(bytes)
  marked[bytes.length - 2] = rootMarker.length
  marked.set(rootMarker, bytes.length)
  return marked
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
export function unpack(bytes: Uint8Array, asProject = false) {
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
  const files = decode(Object.entries(result))
  const marked = rootMarker.every((byte, i) => bytes[bytes.length - rootMarker.length + i] === byte)
  return asProject && !marked ? flattenRoot(files) : files
}
export function decode(entries: [string, Uint8Array][]) {
  const out: Files = {}
  let size = 0
  const sources = entries.filter(([path]) => !ignored.test(path))
  if (!sources.length) throw Error('No project files found.')
  if (sources.length > limit) throw Error('This import exceeds 500 files.')
  assertProjectPaths(sources.map(([path]) => path))
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  for (const [raw, bytes] of sources) {
    const path = safePath(raw)
    if ((size += bytes.length) > max) throw Error('This import exceeds 48 MB.')
    let body: string | Uint8Array = bytes
    if (isEditablePath(path)) {
      try {
        // A binary .dat or UTF-16 file may also be syntactically valid UTF-8.
        if (!bytes.includes(0)) body = decoder.decode(bytes)
      } catch {
        // Keep non-UTF-8 assets byte-for-byte, without replacement characters.
      }
      if (typeof body !== 'string' && /\.tex$/i.test(path))
        throw Error('Save ' + path + ' in UTF-8 before importing.')
    }
    out[path] = body
  }
  return out
}
export async function readImport(list: File[], folder = false, asProject = false) {
  if (!list.length) throw Error('Select files to import.')
  if (!folder && list.length === 1 && /\.zip$/i.test(list[0].name)) {
    if (list[0].size > max) throw Error('Choose an archive under 48 MB.')
    return unpack(new Uint8Array(await list[0].arrayBuffer()), asProject)
  }
  const sources = list
    .map((file) => ({
      file,
      path: folder ? file.webkitRelativePath.split('/').slice(1).join('/') : file.name,
    }))
    .filter(({ path }) => !ignored.test(path))
  if (sources.length > limit || sources.reduce((n, { file }) => n + file.size, 0) > max)
    throw Error('Choose up to 500 files and 48 MB.')
  assertProjectPaths(sources.map(({ path }) => path))
  return decode(
    await Promise.all(
      sources.map(async ({ file, path }): Promise<[string, Uint8Array]> => [
        path,
        new Uint8Array(await file.arrayBuffer()),
      ]),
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
