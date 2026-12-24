import { pack, unpack, flattenRoot } from './archive.ts'
import { project, mainCandidates, isTex, type Project } from './project.ts'
const manifest = 'Leafset-backup.txt'
export const maxBackup = 48 * 1024 * 1024
export function backup(p: Project) {
  if (Object.keys(p.files).some((name) => name.toLowerCase() === manifest.toLowerCase()))
    throw Error('Rename ' + manifest + ' before saving a backup.')
  const meta = JSON.stringify({ format: 'Leafset/1', name: p.name, main: p.main, engine: p.engine })
  const bytes = pack({ ...p.files, [manifest]: meta })
  // A copy that cannot be reopened must never be reported as a successful backup.
  const check = unpack(bytes)
  if (Object.keys(check).length !== Object.keys(p.files).length + 1 || typeof check[p.main] !== 'string')
    throw Error('Some files cannot be backed up. Check file names and the main document.')
  return bytes
}
export function restore(bytes: Uint8Array, filename: string) {
  let files = unpack(bytes)
  const info = files[manifest]
  let meta
  if (typeof info === 'string' && info.length < 4096 && info.startsWith('{"format":"Leafset/1",')) {
    meta = JSON.parse(info)
    delete files[manifest]
  } else files = flattenRoot(files)
  const root: unknown = meta?.main
  const main =
    typeof root === 'string' &&
    isTex(root) &&
    Object.hasOwn(files, root) &&
    typeof files[root] === 'string'
      ? root
      : mainCandidates(files)[0]
  if (!main) throw Error('No LaTeX document found in this ZIP.')
  const label = typeof meta?.name === 'string' ? meta.name : filename.replace(/\.zip$/i, '')
  const copy = project(label.replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, 120) + ' (copy)', files, main)
  if (['pdfLaTeX', 'XeLaTeX', 'LuaLaTeX'].includes(meta?.engine)) copy.engine = meta.engine
  return copy
}
