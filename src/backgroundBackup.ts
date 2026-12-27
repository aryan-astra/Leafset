import { useSyncExternalStore } from 'react'
import {
  connection,
  copyName,
  folderPermission,
  needsReconnect,
  saveBackup,
  serviceName,
  type Destination,
  type Folder,
  type Service,
} from './backupDestinations'
import { compressForBackup } from './copies'
import { demo } from './mode'
import { scope } from './libraryProfile'
import { cloudNames } from './cloudDrive'
import { projectSummaries, storedProject } from './storage'

export const backupIntervals = [1, 5, 15, 30, 60, 120, 360]
type SavedDestination = { folder: Folder } | { service: Service }
type SavedProject = { revision: number; digest: string }
type Plan = {
  id: string
  destination: SavedDestination
  minutes: number
  nextAt: number
  lastSaved?: number
  error?: string
  projects: Record<string, SavedProject>
}
type Status = { plan?: Plan; running?: boolean; connected?: boolean; error?: string }

const key = demo ? 'leafset-preview-backups' : 'leafset-backups' + scope
const changes = new BroadcastChannel(key)
const listeners = new Set<() => void>()
let status: Status = {}
let timer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | undefined
let arm: { id: string; target: Exclude<Destination, { folder: Folder }> } | undefined
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(key, 1)
  request.onupgradeneeded = () => request.result.createObjectStore('settings')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function readPlan(): Promise<Plan | undefined> {
  const request = (await database).transaction('settings').objectStore('settings').get('schedule')
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      const plan: Plan | undefined = request.result
      // Leave unsupported schedules dormant without deleting archived projects.
      if (
        plan &&
        'service' in plan.destination &&
        !Object.values(cloudNames).includes(plan.destination.service)
      )
        return resolve(undefined)
      resolve(plan)
    }
    request.onerror = () => reject(request.error)
  })
}

async function writePlan(plan?: Plan) {
  const tx = (await database).transaction('settings', 'readwrite')
  const store = tx.objectStore('settings')
  if (plan) store.put(plan, 'schedule')
  else store.delete('schedule')
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || Error('Could not save backup settings.'))
  })
  changes.postMessage(null)
}

function availableTarget(plan: Plan): Destination | undefined {
  if ('folder' in plan.destination) return plan.destination
  if (arm?.id === plan.id && connection(arm.target).expires > Date.now()) return arm.target
}

function publish(next: Status) {
  status = next
  for (const listen of listeners) listen()
  clearTimeout(timer)
  if (!next.running && next.plan && next.connected) {
    const due = Math.max(0, next.plan.nextAt - Date.now())
    const expires = arm?.id === next.plan.id ? connection(arm.target).expires - Date.now() : Infinity
    timer = setTimeout(() => void runBackup(), Math.min(due, expires) + 10)
  }
}

function publishPlan(plan?: Plan) {
  publish({ plan, connected: Boolean(plan && availableTarget(plan)) })
}

function refreshPlan() {
  return readPlan()
    .then(publishPlan)
    .catch(() => publish({ error: 'Backup settings are unavailable.' }))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useBackupStatus() {
  return useSyncExternalStore(subscribe, () => status)
}

export async function savedBackupFolder() {
  const plan = await readPlan()
  const folder = plan && 'folder' in plan.destination ? plan.destination.folder : undefined
  if (folder && (await folderPermission(folder))) return folder
}

// A folder name or a provider label can belong to more than one destination.
export async function matchesBackupTarget(plan: Plan, target: Destination): Promise<boolean> {
  if ('folder' in target)
    return (
      'folder' in plan.destination &&
      (await plan.destination.folder.isSameEntry(target.folder).catch(() => false))
    )
  return (
    'service' in plan.destination &&
    plan.destination.service === serviceName(target) &&
    arm?.id === plan.id &&
    connection(arm.target).credential === connection(target).credential
  )
}

export async function enableBackups(target: Destination, minutes: number) {
  if (!backupIntervals.includes(minutes)) throw Error('Choose a backup interval.')
  if ('folder' in target && !(await folderPermission(target.folder, true)))
    throw Error('Allow access to the backup folder first.')
  if (!('folder' in target) && connection(target).expires <= Date.now())
    throw Error('Reconnect your cloud storage first.')

  await navigator.locks.request(key, async () => {
    const previous = await readPlan()
    const same = previous && (await matchesBackupTarget(previous, target))
    const plan: Plan = {
      id: crypto.randomUUID(),
      destination: 'folder' in target ? { folder: target.folder } : { service: serviceName(target) },
      minutes,
      nextAt: 0,
      projects: same ? previous.projects : {},
      lastSaved: same ? previous.lastSaved : undefined,
    }
    await writePlan(plan)
    arm = 'folder' in target ? undefined : { id: plan.id, target }
    publishPlan(plan)
  })
}

async function removePlan(target?: Destination) {
  const current = status.plan ?? (await readPlan())
  if (!current || (target && !(await matchesBackupTarget(current, target)))) return
  if (status.plan?.id === current.id) controller?.abort()
  changes.postMessage({ stop: current.id })
  await navigator.locks.request(key, async () => {
    const plan = await readPlan()
    if (plan?.id !== current.id || (target && !(await matchesBackupTarget(plan, target)))) return
    await writePlan()
    arm = undefined
    publishPlan()
  })
}

export function disableBackups() {
  return removePlan()
}

export function disconnectBackups(target: Destination) {
  return removePlan(target)
}

export function pauseConnection(target: Exclude<Destination, { folder: Folder }>) {
  if (arm && connection(arm.target).credential === connection(target).credential) {
    controller?.abort()
    arm = undefined
    publishPlan(status.plan)
  }
}

// A lock coordinates browser tabs. Re-read local state once the previous pass releases it.
function runBackup(ids?: string[], force = false): Promise<boolean> {
  return navigator.locks
    .request(key, async () => {
      const plan = await readPlan()
      if (!plan) return true
      const target = availableTarget(plan)
      if (!target) {
        publishPlan(plan)
        return false
      }
      if (!force && plan.nextAt > Date.now()) {
        publishPlan(plan)
        return !plan.error
      }

      const request = new AbortController()
      controller = request
      const signal = request.signal
      clearTimeout(timer)
      publish({ plan, connected: true, running: true })
      let error: string | undefined
      try {
        if ('folder' in target && !(await folderPermission(target.folder)))
          throw Error('Allow access to the backup folder in Storage.')
        const projects = ids
          ? ids.map((id) => ({ id, name: 'Project', revision: undefined }))
          : await projectSummaries()
        if (!ids) {
          const existing = new Set(projects.map((p) => p.id))
          for (const id of Object.keys(plan.projects)) if (!existing.has(id)) delete plan.projects[id]
        }
        for (const row of projects) {
          signal.throwIfAborted()
          if (row.revision !== undefined && plan.projects[row.id]?.revision === row.revision) continue
          try {
            // Load changed projects one at a time, with the newest committed revision.
            const p = await storedProject(row.id)
            if (!p || plan.projects[p.id]?.revision === p.revision) continue
            signal.throwIfAborted()
            const { bytes, digest } = await compressForBackup(p)
            signal.throwIfAborted()
            if (plan.projects[p.id]?.digest !== digest) {
              // Reuse the same name if a local acknowledgment gets interrupted.
              const suffix = p.id.slice(0, 8) + '-r' + p.revision + '-' + digest.slice(0, 12)
              const name = copyName(p.name, p.updated, suffix)
              await saveBackup(target, name, bytes, signal)
              plan.lastSaved = Date.now()
            }
            plan.projects[p.id] = { revision: p.revision, digest }
            await writePlan(plan)
          } catch (e) {
            signal.throwIfAborted()
            const message = (e as Error).message
            error ||= `${row.name}: ${message}`
            if (!('folder' in target) && needsReconnect(message)) {
              arm = undefined
              break
            }
          }
        }
      } catch (e) {
        error = (e as Error).message
      } finally {
        controller = undefined
      }
      if (signal.aborted) return false
      const nextAt = Date.now() + (error ? 30000 : plan.minutes * 60000)
      // Targeted leave saves also keep the next whole-library pass on schedule.
      plan.nextAt = ids ? Math.min(plan.nextAt, nextAt) : nextAt
      // A successful flush for one project cannot clear another project's failure.
      if (!ids || error) plan.error = error
      await writePlan(plan)
      publishPlan(plan)
      return !error
    })
    .catch(() => {
      publish({ error: 'Automatic backups could not run. Open Storage to check your settings.' })
      return false
    })
}

export async function flushBackups(id: string): Promise<boolean> {
  if (!(await readPlan().catch(() => status.plan))) return true
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      runBackup([id], true),
      new Promise<boolean>((resolve) => {
        timeout = setTimeout(() => resolve(false), 1500)
      }),
    ])
  } finally {
    clearTimeout(timeout)
  }
}

changes.addEventListener('message', ({ data }) => {
  if (data?.stop && data.stop === status.plan?.id) {
    clearTimeout(timer)
    controller?.abort()
    return
  }
  if (!controller) void refreshPlan()
})
window.addEventListener('online', () => void runBackup(undefined, true))
document.addEventListener('visibilitychange', () => {
  if (document.hidden) void runBackup(undefined, true)
  else void runBackup()
})
window.addEventListener('pagehide', () => {
  if (!document.hidden) void runBackup(undefined, true)
})
window.addEventListener('leafset-hidden-save', (event) => {
  const ids = (event as CustomEvent<string[]>).detail
  void runBackup(ids, true)
})
void refreshPlan()
