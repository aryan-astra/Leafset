import { pack, unpack } from './archive.ts'
import { fingerprint } from './backup.ts'
import { project, isTex, type Project, type Note } from './project.ts'

const manifest = 'Leafset-sync.txt'
export const initialVersion = '0'.repeat(32)
export const idPattern = '[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}'
const validId = new RegExp('^' + idPattern + '$')

function comments(input: unknown, files: Project['files']) {
  const result: Record<string, Note[]> = {}
  if (!input || typeof input !== 'object') return result
  for (const [key, notes] of Object.entries(input)) {
    if (!Object.hasOwn(files, key) || !Array.isArray(notes)) continue
    result[key] = notes.map((note) => {
      const { id, author, line, quote, body } = note
      if (
        ![id, author, quote, body].every((value) => typeof value === 'string') ||
        !Number.isSafeInteger(line) ||
        line < 1
      )
        throw Error('Invalid comment in synced project.')
      return { id, author, line, quote, body }
    })
  }
  return result
}
async function digest(p: Project, id: string, parent: string, starred: boolean) {
  const content = await fingerprint(p)
  const identity = [id, p.created, content, comments(p.comments, p.files), starred]
  const hash = async (data: unknown) =>
    Array.from(
      new Uint8Array(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data))),
      ),
      (b) => b.toString(16).padStart(2, '0'),
    )
      .join('')
      .slice(0, 32)
  const signature = await hash(identity)
  return { signature, version: await hash([parent, signature]) }
}

export async function encodeSync(p: Project, id: string, parent: string, starred: boolean) {
  if (!validId.test(id) || !/^[a-f0-9]{32}$/.test(parent)) throw Error('Invalid project identifier.')
  if (Object.keys(p.files).some((key) => key.toLowerCase() === manifest.toLowerCase()))
    throw Error('Rename ' + manifest + ' before syncing.')
  const info = JSON.stringify({
    format: 'Leafset/2',
    id,
    parent,
    starred,
    name: p.name,
    created: p.created,
    updated: p.updated,
    main: p.main,
    engine: p.engine,
    comments: comments(p.comments, p.files),
  })
  const bytes = pack({ ...p.files, [manifest]: info }, true)
  const { signature, version } = await digest(p, id, parent, starred)
  // Validate the exact archive before acknowledging it as recoverable.
  await decodeSync(bytes, id, parent, version)
  return { bytes, signature, version }
}

export async function decodeSync(bytes: Uint8Array, id: string, parent: string, version: string) {
  const files = unpack(bytes, false, manifest),
    raw = files[manifest]
  if (typeof raw !== 'string' || raw.length > 2_000_000) throw Error('Invalid sync metadata.')
  delete files[manifest]
  const meta = JSON.parse(raw)
  const { name, main, engine, created, updated, starred } = meta
  if (
    meta.format !== 'Leafset/2' ||
    meta.id !== id ||
    meta.parent !== parent ||
    !validId.test(id) ||
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 1024 ||
    typeof main !== 'string' ||
    !isTex(main) ||
    typeof files[main] !== 'string' ||
    !['XeLaTeX', 'LuaLaTeX', 'pdfLaTeX'].includes(engine) ||
    typeof starred !== 'boolean' ||
    ![created, updated].every(
      (value) => Number.isSafeInteger(value) && value >= 0 && value < 8640000000000000,
    )
  )
    throw Error('Invalid synced project.')
  const p: Project = {
    ...project(name, files, main),
    id,
    name,
    created,
    updated,
    engine,
    comments: comments(meta.comments, files),
  }
  const actual = await digest(p, id, parent, starred)
  if (version !== actual.version) throw Error('The downloaded project does not match its revision.')
  return { project: p, starred, signature: actual.signature }
}
