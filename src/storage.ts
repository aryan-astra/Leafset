import { record } from './diagnostics.ts'
import { demo } from './mode'
import type { Project } from './project'
import { scope } from './libraryProfile'
const openLibrary = (name: string) =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('projects', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
const db = openLibrary(demo ? 'leafset-demo' : 'leafset-v0' + scope)
let local: Promise<IDBDatabase> | undefined
export async function library(localOnly = false): Promise<Project[]> {
  const source = localOnly && scope ? (local ??= openLibrary('leafset-v0')) : db
  const request = (await source).transaction('projects').objectStore('projects').getAll()
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result.sort((a, b) => b.updated - a.updated))
    request.onerror = () => reject(request.error)
  })
}
export async function storedProject(id: string): Promise<Project | undefined> {
  const request = (await db).transaction('projects').objectStore('projects').get(id)
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export function persist(p: Project, remove = false) {
  return persistMany([p], remove)
}
// A stale project or storage failure must leave every other selected project intact.
export async function persistMany(projects: Project[], remove = false): Promise<void> {
  const tx = (await db).transaction('projects', 'readwrite')
  const store = tx.objectStore('projects')
  return new Promise((resolve, reject) => {
    for (const p of projects) {
      const read = store.get(p.id)
      read.onsuccess = () => {
        const revision = read.result?.revision ?? -1
        if (revision !== p.revision - (remove ? 0 : 1)) {
          reject(Error('Project changed in another tab. Export this copy as ZIP before reloading.'))
          tx.abort()
          return
        }
        if (remove) store.delete(p.id)
        else store.put(p)
      }
    }
    tx.oncomplete = () => {
      resolve()
      if (scope) window.dispatchEvent(new Event('leafset-saved'))
      if (!remove && document.hidden)
        window.dispatchEvent(
          new CustomEvent('leafset-hidden-save', { detail: projects.map((p) => p.id) }),
        )
    }
    tx.onabort = () =>
      reject(tx.error || Error('Local storage unavailable. Export a ZIP to keep your work.'))
  })
}
export function download(name: string, bytes: Uint8Array, type: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type }))
  link.download = name.replace(/[\\/:*?"<>|]/g, '-')
  link.click()
  record('download')
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
