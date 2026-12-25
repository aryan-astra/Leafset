import type { Project } from './project'
import { persist } from './storage'
import type { decodeSync, encodeSync } from './syncArchive'
export function uploadArchive(p: Project, id: string, parent: string, starred: boolean) {
  const { name, main, engine, files, created, updated, comments } = p
  return work<Awaited<ReturnType<typeof encodeSync>>>({
    task: 'encode',
    project: { name, main, engine, files, created, updated, comments },
    id,
    parent,
    starred,
  })
}
export function downloadArchive(bytes: Uint8Array, id: string, parent: string, version: string) {
  return work<Awaited<ReturnType<typeof decodeSync>>>({ task: 'decode', bytes, id, parent, version })
}
function work<T>(input: unknown) {
  return new Promise<T>((resolve, reject) => {
    const worker = new Worker(new URL('./backup.worker.ts', import.meta.url), { type: 'module' })
    function finish() {
      clearTimeout(timer)
      worker.terminate()
    }
    const timer = setTimeout(() => {
      finish()
      reject(Error('Backup timed out. Try a smaller project.'))
    }, 60000)
    worker.onmessage = ({ data }) => {
      finish()
      if (data.error) reject(Error(data.error))
      else resolve(data.value)
    }
    worker.onerror = () => {
      finish()
      reject(Error('Unable to process the ZIP.'))
    }
    worker.postMessage(input)
  })
}
export function compress({ name, files, main, engine }: Project) {
  return work<Uint8Array>({ name, files, main, engine })
}
export function compressForBackup({ name, files, main, engine }: Project) {
  return work<{ bytes: Uint8Array; digest: string }>({ name, files, main, engine, fingerprint: true })
}
export async function importCopy(bytes: Uint8Array, name: string) {
  const p = await work<Project>({ bytes, name })
  await persist(p)
  return p.name
}
