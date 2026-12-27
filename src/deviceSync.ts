import { useEffect, useSyncExternalStore } from 'react'
import { cloudDrive, disconnectCloud, type Drive, type RemoteFile } from './cloudDrive'
import { type Folder, folderPermission } from './backupDestinations'
import { maxBackup } from './backup'
import { writeFolderFile } from './folderWrites'
import { currentProfile, profile, scope, savedFolder, switchLibrary } from './libraryProfile'
import { choose, themes, type Theme } from './theme'
import { reconcile, type Cursors } from './reconcile'
import { downloadArchive, uploadArchive } from './copies'
import {
  flushLeafsetProjects,
  loadProject,
  projectSummaries,
  persist,
  persistMany,
  storedProject,
} from './storage'
import { project } from './project'
import type { ProjectSummary } from './librarySchema'
import { android } from './hosted'
import { androidDrive, disconnectAndroidFolder } from './androidDrive'

const key = 'leafset-sync' + scope
const channel = profile ? new BroadcastChannel(key) : undefined
const observers = new Set<() => void>()
const starred = (id: string) => localStorage.getItem('star:' + id + scope) === '1'
const versions = (): Cursors => JSON.parse(localStorage.getItem(key + '.versions') || '{}')

// Compare only committed revisions and stars. A last-sync timestamp alone cannot
// tell us whether edits made during or after that transfer reached the drive.
export function waitingToSync(
  rows: Pick<ProjectSummary, 'id' | 'revision'>[],
  isStarred: (id: string) => boolean = starred,
) {
  if (!profile) return 0
  try {
    const saved = versions()
    let count = 0
    for (const row of rows) {
      const cursor = saved[row.id]
      if (cursor?.revision !== row.revision || cursor.starred !== isStarred(row.id)) count++
    }
    return count
  } catch {
    return undefined
  }
}

type SyncStatus = {
  running?: boolean
  error?: string
  last?: number
  pending?: number
  conflicts?: number
  minutes: number
  paused?: boolean
  stale?: boolean
}
const intervals = [1, 5, 15, 30, 60]
let status: SyncStatus = {
  minutes: Number(localStorage.getItem(key + '.interval')) || 5,
  paused: localStorage.getItem(key + '.paused') === '1',
  last: Number(localStorage.getItem(key + '.last')) || undefined,
}
let active: string | undefined
let inFlight: Promise<void> | undefined
let controller: AbortController | undefined
let mounted = false
function emit(next: Partial<SyncStatus>) {
  status = { ...status, ...next }
  observers.forEach((listener) => listener())
}
export function useSyncStatus() {
  return useSyncExternalStore(
    (callback) => {
      observers.add(callback)
      return () => observers.delete(callback)
    },
    () => status,
  )
}
export function setSyncInterval(minutes: number) {
  if (!validLibrary() || !intervals.includes(minutes)) return
  localStorage.setItem(key + '.interval', String(minutes))
  emit({ minutes })
}
export function pauseSync(paused: boolean) {
  if (!validLibrary()) return
  localStorage.setItem(key + '.paused', paused ? '1' : '0')
  if (paused) controller?.abort()
  emit({ paused })
  if (!paused) void syncNow()
}

async function folderDrive(account: string, signal: AbortSignal): Promise<Drive> {
  if (android) return androidDrive(account, signal)
  const handle = (await savedFolder(account)) as Folder
  if (!(await folderPermission(handle))) throw Error('Allow access to this folder in Storage.')
  signal.throwIfAborted()
  const root = (await handle.getDirectoryHandle('Leafset', { create: true })) as Folder
  return {
    async list() {
      const items: RemoteFile[] = []
      for await (const entry of root.values()) {
        signal.throwIfAborted()
        if (entry.kind !== 'file' || !entry.name.startsWith('ls2-')) continue
        // Opening a new writable creates an empty placeholder until close succeeds.
        // Ignore it so the next pass can retry an interrupted write.
        const { size } = await (entry as FileSystemFileHandle).getFile()
        if (size) items.push({ id: entry.name, name: entry.name, size })
      }
      return items
    },
    put: (name, bytes) => writeFolderFile(root, name, bytes, signal),
    async read({ name }) {
      const file = await (await root.getFileHandle(name)).getFile()
      if (file.size > (name.endsWith('.json') ? 65536 : maxBackup))
        throw Error('Synced file is too large.')
      return new Uint8Array(await file.arrayBuffer())
    },
  }
}
function settings() {
  return {
    theme: localStorage.getItem('leafsetTheme' + scope) || 'cosmos',
    font: Number(localStorage.getItem('fontSize' + scope)) || 12.5,
    layout: localStorage.getItem('projectLayout' + scope) === 'grid' ? 'grid' : 'list',
  }
}
async function syncSettings(drive: Drive, entries: RemoteFile[], signal: AbortSignal) {
  const saved = JSON.parse(localStorage.getItem(key + '.display') || 'null')
  const current = JSON.stringify(settings())
  const latest = entries
    .filter((f) => /^ls2-display-\d{10}-[a-f0-9-]{36}\.json$/.test(f.name))
    .sort((a, b) => b.name.localeCompare(a.name))[0]
  let name = latest?.name
  if (latest && saved?.name !== name && (!saved || saved.current === current)) {
    const value = JSON.parse(new TextDecoder().decode(await drive.read(latest)))
    signal.throwIfAborted()
    if (
      !value ||
      typeof value.theme !== 'string' ||
      !Object.hasOwn(themes, value.theme) ||
      !Number.isFinite(value.font) ||
      value.font < 12 ||
      value.font > 22 ||
      !['grid', 'list'].includes(value.layout)
    )
      throw Error('Invalid synced display settings.')
    if (JSON.stringify(settings()) !== current) return
    choose(value.theme as Theme)
    localStorage.setItem('fontSize' + scope, String(value.font))
    localStorage.setItem('projectLayout' + scope, value.layout)
    window.dispatchEvent(new Event('leafset-display'))
  } else if (!latest || saved?.current !== current) {
    const generation = 1 + Number(latest?.name.split('-')[2] || 0)
    name = 'ls2-display-' + String(generation).padStart(10, '0') + '-' + crypto.randomUUID() + '.json'
    await drive.put(name, new TextEncoder().encode(current))
    localStorage.setItem(key + '.display', JSON.stringify({ name, current }))
    return
  }
  localStorage.setItem(key + '.display', JSON.stringify({ name, current: JSON.stringify(settings()) }))
}

function validLibrary() {
  if (!profile || status.stale) return false
  const current = currentProfile()
  if (current?.provider === profile.provider && current.account === profile.account) return true
  controller?.abort()
  emit({ error: 'Library changed in another tab. Reload to continue.', paused: true, stale: true })
  return false
}
function changed() {
  window.dispatchEvent(new Event('leafset-library'))
}
async function run() {
  if (!profile || !validLibrary() || status.paused) return
  const request = new AbortController()
  controller = request
  const { signal } = request
  emit({ running: true, error: undefined })
  try {
    await navigator.locks.request(key, { signal }, async () => {
      if (!profile || !validLibrary() || localStorage.getItem(key + '.paused') === '1') return
      const drive =
        profile.provider === 'folder'
          ? await folderDrive(profile.account, signal)
          : cloudDrive(profile, signal)
      const entries = await drive.list()
      if (!validLibrary()) return
      signal.throwIfAborted()
      if (!(await flushLeafsetProjects())) throw Error('Save your latest edits before syncing.')
      const cursors = versions()
      const locks = (await navigator.locks.query()).held || []
      const result = await reconcile(drive, entries, await projectSummaries(), {
        signal,
        cursors,
        load: loadProject,
        encode: uploadArchive,
        decode: downloadArchive,
        save: () => localStorage.setItem(key + '.versions', JSON.stringify(cursors)),
        starred,
        busy: (id) => active === id || locks.some((l) => l.name === key + ':' + id),
        async store(p, starred) {
          signal.throwIfAborted()
          await navigator.locks.request(key + ':' + p.id, { ifAvailable: true }, async (lock) => {
            signal.throwIfAborted()
            if (!lock || active === p.id) throw Error('Close the open project to receive its updates.')
            await persist(p)
            if (starred) localStorage.setItem('star:' + p.id + scope, '1')
            else localStorage.removeItem('star:' + p.id + scope)
            localStorage.removeItem('cover:' + p.id + scope)
          })
        },
      })
      if (!validLibrary()) return
      signal.throwIfAborted()
      if (result.pulled) {
        changed()
        channel?.postMessage('reload')
      }
      emit({ pending: result.pending, conflicts: result.conflicts || status.conflicts })
      await syncSettings(drive, entries, signal)
      if (!validLibrary()) return
      signal.throwIfAborted()
      if (result.error) throw Error(result.error)
      if (result.pending) return
      const last = Date.now()
      localStorage.setItem(key + '.last', String(last))
      emit({ last })
    })
  } catch (e) {
    if (!signal.aborted)
      emit({
        error:
          navigator.onLine || profile.provider === 'folder'
            ? (e as Error).message
            : 'Offline. Changes are saved here and will retry when online.',
      })
  } finally {
    controller = undefined
    emit({ running: false })
  }
}

export function syncNow(): Promise<void> {
  // Resume can race with the previous pass unwinding after a pause.
  if (inFlight && controller?.signal.aborted && !status.paused) return inFlight.then(syncNow)
  if (!inFlight)
    inFlight = run().finally(() => {
      inFlight = undefined
    })
  return inFlight
}
export async function leaveLibrary() {
  if (!profile || !validLibrary()) return
  controller?.abort()
  await inFlight
  if (!(await flushLeafsetProjects())) throw Error('Save your latest edits before disconnecting.')
  await navigator.locks.request(key, { ifAvailable: true }, async (lock) => {
    // A lock can be released before the other tab's last storage event
    // reaches us. Never queue a destructive action behind another tab.
    if (!lock) throw Error('Another tab is syncing this library. Check the selection and try again.')
    if (!profile || !validLibrary()) return
    const previous = profile
    try {
      await switchLibrary(undefined, async () => {
        if (previous.provider !== 'folder') await disconnectCloud(previous.provider)
        else if (android) await disconnectAndroidFolder(previous.account)
      })
    } catch (error) {
      if (validLibrary()) throw error
    }
  })
}

export async function copyLocal(ids: string[]) {
  if (!profile || !validLibrary()) throw Error('Open a synced library first.')
  if (!ids.length) throw Error('Choose a project first.')
  const incoming = await Promise.all([...new Set(ids)].map((id) => storedProject(id, true)))
  const stars: string[] = []
  const copies = incoming.map((p) => {
    if (!p) throw Error('A selected project is no longer available. Reopen Storage and try again.')
    const copy = project(p.name, p.files, p.main)
    if (localStorage.getItem('star:' + p.id) === '1') stars.push('star:' + copy.id + scope)
    return { ...copy, engine: p.engine, comments: p.comments, created: p.created }
  })
  if (!validLibrary()) throw Error('Open a synced library first.')
  try {
    for (const key of stars) localStorage.setItem(key, '1')
    await persistMany(copies)
  } catch (error) {
    for (const key of stars) localStorage.removeItem(key)
    throw error
  }
  changed()
  await inFlight
  await syncNow()
}

export function useDeviceSync(inside: boolean, projectId?: string) {
  useEffect(() => {
    if (!profile || !inside) return
    mounted = true
    const listen = new AbortController()
    const opts = { signal: listen.signal }
    let flushQueued = false
    const tick = () => {
      if (mounted && !status.paused && validLibrary()) void syncNow()
    }
    // The visibility event can start a pass before the editor finishes its
    // IndexedDB transaction. Give the final committed edit a pass of its own.
    const afterSave = async () => {
      if (!document.hidden || flushQueued) return
      flushQueued = true
      await inFlight
      flushQueued = false
      tick()
    }
    const timer = window.setInterval(() => {
      if (!document.hidden && Date.now() - (status.last || 0) >= status.minutes * 60000) tick()
    }, 30000)
    window.addEventListener('online', tick, opts)
    window.addEventListener('leafset-saved', afterSave, opts)
    window.addEventListener(
      'storage',
      (e) => {
        if (!validLibrary()) return
        if (e.key === key + '.paused') {
          if (e.newValue === '1') controller?.abort()
          emit({ paused: e.newValue === '1' })
        }
        if (e.key === key + '.last') emit({ last: Number(e.newValue) })
        if (e.key === key + '.interval') emit({ minutes: Number(e.newValue) })
      },
      opts,
    )
    document.addEventListener('visibilitychange', tick, opts)
    channel?.addEventListener('message', changed, opts)
    tick()
    return () => {
      mounted = false
      listen.abort()
      clearInterval(timer)
      controller?.abort()
    }
  }, [inside])
  useEffect(() => {
    if (!profile || !inside) return
    active = projectId
    if (!projectId) return
    let release: () => void
    const opened = new Promise<void>((resolve) => {
      release = resolve
    })
    void navigator.locks.request(key + ':' + projectId, { mode: 'shared' }, () => opened)
    return () => {
      active = undefined
      release()
      window.setTimeout(() => {
        void Promise.resolve(inFlight).then(() => {
          if (mounted) void syncNow()
        })
      }, 0)
    }
  }, [inside, projectId])
}
