import { record } from './diagnostics.ts'
import { demo } from './mode'
import type { Project } from './project'
import { libraryVersion, projectSummary, upgradeLibrary, type ProjectSummary } from './librarySchema'
import { scope } from './libraryProfile'

declare global {
  interface Window {
    LeafsetAndroid?: { postMessage: (message: string) => void }
    flushLeafsetProjects: () => Promise<boolean>
  }
}

const database = demo ? 'leafset-demo' : 'leafset-v0' + scope
const connections = new Map<string, Promise<IDBDatabase>>()
function openLibrary(name: string) {
  const current = connections.get(name)
  if (current) return current
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, libraryVersion)
    request.onupgradeneeded = (event) => {
      if (connections.get(name) !== opening) return request.transaction!.abort()
      upgradeLibrary(request.result, request.transaction!, event.oldVersion)
    }
    request.onblocked = () => reject(Error('Close other Leafset tabs and try again.'))
    request.onsuccess = () => {
      const db = request.result
      // A blocked request can still finish after the caller has already retried.
      if (connections.get(name) !== opening) return db.close()
      db.onclose = db.onversionchange = () => {
        if (connections.get(name) === opening) connections.delete(name)
        db.close()
      }
      resolve(db)
    }
    request.onerror = () => reject(request.error)
  })
  connections.set(name, opening)
  opening.catch(() => {
    if (connections.get(name) === opening) connections.delete(name)
  })
  return opening
}
async function transaction(name: string, mode: 'readonly' | 'readwrite', store = 'projects') {
  // A suspended WebView can lose its connection before the close event arrives.
  // Reopen once, only before a transaction has started. Never replay a write.
  const options = mode === 'readwrite' ? { durability: 'strict' as const } : undefined
  const stores = mode === 'readwrite' ? ['projects', 'catalog'] : store
  const opening = openLibrary(name)
  const db = await opening
  try {
    return db.transaction(stores, mode, options)
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'InvalidStateError') throw error
    if (connections.get(name) === opening) connections.delete(name)
    db.close()
    return (await openLibrary(name)).transaction(stores, mode, options)
  }
}
// Notify only other tabs on the same library, and only after a successful commit.
// No project data is placed on the channel.
const updates =
  typeof BroadcastChannel === 'function' ? new BroadcastChannel(database + ':changes') : null
export function notifyProjectChange() {
  updates?.postMessage('changed')
}
export function watchProjects(refresh: () => void) {
  let timer: number | undefined
  const schedule = () => {
    if (timer !== undefined) return
    timer = window.setTimeout(() => {
      timer = undefined
      refresh()
    }, 120)
  }
  const resume = () => {
    if (!document.hidden) schedule()
  }
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) resume()
  }
  updates?.addEventListener('message', schedule)
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pageshow', restore)
  return () => {
    clearTimeout(timer)
    updates?.removeEventListener('message', schedule)
    document.removeEventListener('visibilitychange', resume)
    window.removeEventListener('pageshow', restore)
  }
}
async function read<T>(
  name: string,
  query: (store: IDBObjectStore) => IDBRequest<T>,
  store = 'projects',
): Promise<T> {
  const tx = await transaction(name, 'readonly', store)
  return new Promise((resolve, reject) => {
    const request = query(tx.objectStore(store))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error || Error('Could not read local projects.'))
  })
}
export async function library(localOnly = false): Promise<Project[]> {
  const name = localOnly && scope ? 'leafset-v0' : database
  const projects = await read(name, (store) => store.getAll())
  return projects.sort((a, b) => b.updated - a.updated)
}
export async function projectSummaries(localOnly = false): Promise<ProjectSummary[]> {
  const name = localOnly && scope ? 'leafset-v0' : database
  const rows = await read<ProjectSummary[]>(name, (store) => store.getAll(), 'catalog')
  return rows.sort((a, b) => b.updated - a.updated)
}
export async function loadProject(row: ProjectSummary): Promise<Project> {
  const project = await storedProject(row.id)
  if (!project || project.revision !== row.revision)
    throw Error('This project changed. Refresh Projects and try again.')
  return project
}
export async function storedProject(id: string, localOnly = false): Promise<Project | undefined> {
  return read(localOnly && scope ? 'leafset-v0' : database, (store) => store.get(id))
}

const pendingWrites = new Set<Promise<void>>()
const editors = new Set<() => Promise<boolean>>()
export function registerProjectFlush(flush: () => Promise<boolean>) {
  editors.add(flush)
  return () => {
    editors.delete(flush)
  }
}
// Desktop exit and explicit transfers must include the debounce window and wait for commits.
export async function flushLeafsetProjects(): Promise<boolean> {
  try {
    do {
      const saves = await Promise.all([...pendingWrites, ...[...editors].map((save) => save())])
      if (saves.includes(false)) return false
    } while (pendingWrites.size)
    return true
  } catch {
    return false
  }
}
window.flushLeafsetProjects = flushLeafsetProjects

export function persist(p: Project, remove = false) {
  return persistMany([p], remove)
}
export function persistMany(projects: Project[], remove?: boolean): Promise<void>
export function persistMany(projects: ProjectSummary[], remove: true): Promise<void>
export async function persistMany(
  projects: (Project | ProjectSummary)[],
  remove = false,
): Promise<void> {
  if (!projects.length) return
  // Keep the key and expected revision fixed across the asynchronous read and put.
  const batch = projects.map((p) => ({ ...p }))
  const task = write(batch, remove).catch((error) => {
    // Only the PDF cache is disposable. The retry must still pass the original revision checks.
    if (
      !remove &&
      error?.name === 'QuotaExceededError' &&
      batch.some((p) => 'preview' in p && p.preview)
    )
      return write(
        batch.map((p) => ({ ...p, preview: undefined })),
        false,
      )
    throw error
  })
  pendingWrites.add(task)
  try {
    await task
  } finally {
    pendingWrites.delete(task)
  }
}
// A stale project or storage failure must leave every other selected project intact.
async function write(batch: (Project | ProjectSummary)[], remove: boolean): Promise<void> {
  const ids = new Set<string>()
  for (const { id, revision } of batch) {
    if (!id || typeof id !== 'string' || !Number.isSafeInteger(revision) || revision < 0)
      throw Error('Invalid project ID or revision. No changes saved.')
    if (ids.has(id)) throw Error('Duplicate project ID. No changes saved.')
    ids.add(id)
  }
  const tx = await transaction(database, 'readwrite')
  const store = tx.objectStore('projects')
  const catalog = tx.objectStore('catalog')
  const revisions = store.index('revision')
  return new Promise((resolve, reject) => {
    let failure: unknown
    const abort = (error: unknown) => {
      failure = error
      tx.abort()
    }
    tx.onabort = () =>
      reject(failure || tx.error || Error('Local storage unavailable. Export a ZIP to keep your work.'))
    tx.oncomplete = () => {
      resolve()
      notifyProjectChange()
      if (scope) window.dispatchEvent(new Event('leafset-saved'))
      if (!remove && document.hidden)
        window.dispatchEvent(new CustomEvent('leafset-hidden-save', { detail: [...ids] }))
    }
    try {
      for (const p of batch) {
        const expected = p.revision - (remove ? 0 : 1)
        const existing = expected < 0 ? store.getKey(p.id) : revisions.getKey([p.id, expected])
        existing.onsuccess = () => {
          try {
            if (expected < 0 ? existing.result !== undefined : existing.result !== p.id)
              throw Error('Project changed in another tab. Export this copy as ZIP before reloading.')
            if (remove) {
              store.delete(p.id)
              catalog.delete(p.id)
            } else {
              if (!('files' in p)) throw Error('Open the full project before editing.')
              store.put(p)
              catalog.put(projectSummary(p))
            }
          } catch (error) {
            abort(error)
          }
        }
      }
    } catch (error) {
      abort(error)
    }
  })
}
export function download(name: string, bytes: Uint8Array, type: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type }))
  link.download = name.replace(/[\\/:*?"<>|]/g, '-')
  if (window.LeafsetAndroid)
    window.LeafsetAndroid.postMessage(JSON.stringify({ url: link.href, name: link.download, type }))
  else link.click()
  record('download')
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
