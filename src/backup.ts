import { pack, unpack } from './archive.ts'
import { project, mainCandidates, isTex, type Project } from './project.ts'
const manifest = 'Leafset-backup.txt'
export const maxBackup = 48 * 1024 * 1024
export async function fingerprint(p: Pick<Project, 'name' | 'main' | 'engine' | 'files'>) {
  const encoder = new TextEncoder()
  async function hash(bytes: Uint8Array<ArrayBuffer>) {
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
  }
  const files = await Promise.all(
    Object.keys(p.files)
      .sort()
      .map(async (path) => {
        const content = p.files[path]
        return [
          path,
          await hash(typeof content === 'string' ? encoder.encode(content) : Uint8Array.from(content)),
        ]
      }),
  )
  return hash(encoder.encode(JSON.stringify([p.name, p.main, p.engine, files])))
}
export function backup(p: Project) {
  if (Object.keys(p.files).some((name) => name.toLowerCase() === manifest.toLowerCase()))
    throw Error('Rename ' + manifest + ' before saving a backup.')
  const meta = JSON.stringify({ format: 'Leafset/1', name: p.name, main: p.main, engine: p.engine })
  const bytes = pack({ ...p.files, [manifest]: meta }, true)
  // A copy that cannot be reopened must never be reported as a successful backup.
  const check = restore(bytes, 'backup.zip')
  if (
    Object.keys(check.files).length !== Object.keys(p.files).length ||
    check.main !== p.main ||
    check.engine !== p.engine
  )
    throw Error('Some files cannot be backed up. Check file names and the main document.')
  return bytes
}
export function restore(bytes: Uint8Array, filename: string) {
  const files = unpack(bytes, true, manifest)
  const info = files[manifest]
  let main = mainCandidates(files)[0]
  let label = filename.replace(/\.zip$/i, '')
  let engine: Project['engine'] | undefined
  if (typeof info === 'string' && info.startsWith('{"format":"Leafset/1",')) {
    if (info.length > 16384) throw Error('Invalid backup metadata.')
    const meta = JSON.parse(info)
    if (
      meta.format !== 'Leafset/1' ||
      typeof meta.name !== 'string' ||
      typeof meta.main !== 'string' ||
      !isTex(meta.main) ||
      !Object.hasOwn(files, meta.main) ||
      typeof files[meta.main] !== 'string' ||
      !['pdfLaTeX', 'XeLaTeX', 'LuaLaTeX'].includes(meta.engine)
    )
      throw Error('Invalid backup metadata. Check the main document and compiler.')
    main = meta.main
    engine = meta.engine
    label = meta.name
    delete files[manifest]
  }
  if (Object.keys(files).length > 500) throw Error('Import limit is 500 files.')
  if (!main) throw Error('No LaTeX document found in this ZIP.')
  const copy = project(label.replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, 120) + ' (copy)', files, main)
  if (engine) copy.engine = engine
  return copy
}
