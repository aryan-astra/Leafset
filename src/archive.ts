import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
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
// fflate extracts files but does not expose or verify the CRC-32 in the directory.
// Read the checksum in filter order (PKWARE APPNOTE §§4.3.12, 4.3.14–16).
function zipDirectory(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const short = (at: number) => view.getUint16(at, true)
  const word = (at: number) => view.getUint32(at, true)
  const long = (at: number) => Number(view.getBigUint64(at, true))
  const invalid = Error('This ZIP is incomplete or damaged. Create a new archive and try again.')
  let end = bytes.length - 22
  const first = Math.max(0, end - 65535)
  while (end >= first && word(end) !== 0x06054b50) end--
  if (end < first || end + 22 + short(end + 20) !== bytes.length) throw invalid
  let cursor = word(end + 16)
  if (end >= 20 && word(end - 20) === 0x07064b50) {
    const zip64 = long(end - 12)
    if (zip64 + 56 > end - 20 || word(zip64) !== 0x06064b50) throw invalid
    cursor = long(zip64 + 48)
  }
  return {
    marked:
      short(end + 20) === rootMarker.length &&
      rootMarker.every((byte, i) => bytes[end + 22 + i] === byte),
    next() {
      if (cursor + 46 > end || word(cursor) !== 0x02014b50) throw invalid
      const flags = short(cursor + 8)
      const checksum = word(cursor + 16)
      cursor += 46 + short(cursor + 28) + short(cursor + 30) + short(cursor + 32)
      if (cursor > end) throw invalid
      return { flags, checksum }
    },
  }
}
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0)
  return n
})
function crc32(bytes: Uint8Array) {
  let crc = -1
  for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255]
  return ~crc >>> 0
}

export function unpack(bytes: Uint8Array, asProject = false, manifest?: string) {
  let count = 0,
    total = 0
  if (bytes.length > max) throw Error('Choose an archive under 48 MB.')
  const directory = zipDirectory(bytes)
  let remainingManifest = manifest
  const records = new Map<string, { path: string; size: number; checksum: number }>()
  const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  const result = unzipSync(bytes, {
    // Some archivers write UTF-8 names without setting the ZIP language flag.
    filenameDecoder(encoded) {
      try {
        return utf8.decode(encoded)
      } catch {
        return strFromU8(encoded, true)
      }
    },
    filter(entry) {
      const { flags, checksum } = directory.next()
      const name = entry.name.replaceAll('\\', '/').replace(/^(?:\.\/)+/, '')
      if (entry.name.endsWith('/') || entry.name.endsWith('\\') || ignored.test(name)) return false
      const path = safePath(name)
      if (records.has(entry.name)) throw Error('Duplicate file: ' + path)
      if (flags & 1) throw Error('Extract the encrypted ZIP before importing ' + path + '.')
      if (entry.attrs >>> 28 === 10) throw Error('Replace the symbolic link with a file: ' + path)
      if (entry.compression === 0 && entry.size !== entry.originalSize)
        throw Error('Damaged ZIP entry: ' + path)
      if (path === remainingManifest) remainingManifest = undefined
      else count++
      if (count > limit || (total += entry.originalSize) > max)
        throw Error('Import limit is 500 files and 48 MB uncompressed.')
      records.set(entry.name, { path, size: entry.originalSize, checksum })
      return true
    },
  })
  const entries: [string, Uint8Array][] = []
  for (const [name, { path, size, checksum }] of records) {
    const data = result[name]
    if (data?.length !== size || crc32(data) !== checksum) throw Error('Damaged ZIP entry: ' + path)
    entries.push([path, data])
  }
  const files = decode(entries, manifest)
  return asProject && !directory.marked ? flattenRoot(files) : files
}
export function decode(entries: [string, Uint8Array][], manifest?: string) {
  const out: Files = {}
  let size = 0
  const sources = entries.filter(([path]) => !ignored.test(path))
  if (!sources.length) throw Error('No project files found.')
  const slots = sources.some(([path]) => path === manifest) ? limit + 1 : limit
  if (sources.length > slots) throw Error('This import exceeds 500 files.')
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
