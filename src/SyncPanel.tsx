import { useEffect, useMemo, useState } from 'react'
import {
  Cloud,
  CloudOff,
  CloudCheck,
  RefreshCw,
  FolderPlus,
  Pause,
  Play,
  LogOut,
  Check,
} from 'lucide-react'
import { profile, libraryName, savedFolder } from './libraryProfile'
import {
  copyLocal,
  leaveLibrary,
  pauseSync,
  setSyncInterval,
  syncNow,
  useSyncStatus,
  waitingToSync,
} from './deviceSync'
import { connectCloud } from './cloudDrive'
import { projectSummaries, watchProjects } from './storage'
import type { ProjectSummary } from './librarySchema'
import { folderPermission, type Folder } from './backupDestinations'
import { android, appPlatform } from './hosted'
import { chooseAndroidFolder } from './androidDrive'

export function SyncIndicator({
  open,
  projects,
  stars,
}: {
  open: () => void
  projects: ProjectSummary[]
  stars: Set<string>
}) {
  const state = useSyncStatus()
  const waiting = useMemo(() => waitingToSync(projects, (id) => stars.has(id)), [projects, stars, state])
  if (!profile) return null
  const message = state.stale
    ? 'Reload library'
    : state.paused
      ? 'Paused'
      : state.error || waiting === undefined
        ? 'Check sync'
        : state.running
          ? 'Syncing…'
          : state.pending || waiting
            ? 'Changes waiting'
            : libraryName
  const Icon =
    state.error || state.paused || waiting === undefined
      ? CloudOff
      : state.running
        ? RefreshCw
        : state.pending || waiting
          ? Cloud
          : CloudCheck
  return (
    <button
      className="syncIndicator"
      aria-label={'Storage · ' + message}
      title={state.error || libraryName}
      onClick={open}
    >
      <Icon className={state.running ? 'spin' : ''} />
      <span>{message}</span>
    </button>
  )
}
export function SyncPanel() {
  const state = useSyncStatus()
  const [waiting, count] = useState<number>()
  useEffect(() => {
    if (!profile || state.running || state.stale) return
    // The panel is also available from an editor whose library list is stale.
    let generation = 0
    const refresh = async () => {
      const current = ++generation
      const rows = await projectSummaries().catch(() => undefined)
      if (generation === current) count(rows && waitingToSync(rows))
    }
    const detach = watchProjects(refresh)
    window.addEventListener('leafset-saved', refresh)
    void refresh()
    return () => {
      generation++
      detach()
      window.removeEventListener('leafset-saved', refresh)
    }
  }, [state.running, state.stale, state.last])
  const [busy, wait] = useState(false)
  const [authorization, setAuthorization] = useState<AbortController>()
  useEffect(() => () => authorization?.abort(), [authorization])
  const [error, warn] = useState('')
  const [note, say] = useState('')
  const [items, list] = useState<{ name: string; id: string }[]>([])
  const [picked, pick] = useState<string[]>([])
  useEffect(() => {
    projectSummaries(true)
      .then((rows) => list(rows.map(({ name, id }) => ({ name, id }))))
      .catch(() => warn('Could not open the local library.'))
  }, [])
  async function run(action: () => Promise<void>) {
    wait(true)
    warn('')
    say('')
    try {
      await action()
    } catch (e) {
      if ((e as Error).name !== 'AbortError') warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  if (!profile) return null
  if (state.stale)
    return (
      <div className="connectStack">
        <small role="alert">{state.error}</small>
        <button className="primary" onClick={() => location.reload()}>
          <RefreshCw /> Reload library
        </button>
      </div>
    )
  const connection = profile
  async function reconnect() {
    if (connection.provider === 'folder') {
      if (android) await chooseAndroidFolder(connection.account)
      else if (!(await folderPermission((await savedFolder(connection.account)) as Folder, true)))
        throw Error('Folder access was denied.')
    } else {
      const request = new AbortController()
      setAuthorization(request)
      try {
        await connectCloud(connection.provider, connection.account, request.signal)
      } finally {
        setAuthorization(undefined)
      }
    }
    await syncNow()
  }
  const status = state.paused
    ? 'Sync paused'
    : state.running
      ? 'Checking for changes…'
      : state.error
        ? 'Sync interrupted'
        : state.pending || waiting
          ? 'Changes waiting'
          : state.last && waiting === 0
            ? 'Last synced ' + new Date(state.last).toLocaleString()
            : 'Waiting to sync'
  return (
    <div className="connectStack">
      <div className="syncHead">
        <Cloud />
        <div>
          <strong>{libraryName}</strong>
          <small role="status">{status}</small>
        </div>
        <button
          aria-label={state.paused ? 'Resume sync' : 'Pause sync'}
          title={state.paused ? 'Resume sync' : 'Pause sync'}
          onClick={() => pauseSync(!state.paused)}
        >
          {state.paused ? <Play /> : <Pause />}
        </button>
      </div>
      <small>
        Open the same {connection.provider === 'folder' ? 'folder' : 'account'} on another device to pick
        up your projects, stars, theme, text size and layout. AI connections stay on each device.
      </small>
      {!!state.pending && (
        <small>Return to Projects and close other tabs editing this paper to receive its changes.</small>
      )}
      {!state.running && !!waiting && (
        <small role="status">
          {waiting} {waiting === 1 ? 'project is' : 'projects are'} waiting to sync. Changes are saved on
          this device.
        </small>
      )}
      {!!state.conflicts && (
        <small>
          Both devices edited the same project. Both versions are in Projects. Look for “(conflict)”.
        </small>
      )}
      {state.error && !authorization && (
        <>
          <small role="alert">{state.error}</small>
          <button className="outline" onClick={() => run(reconnect)} disabled={busy || state.running}>
            Reconnect {libraryName}
          </button>
        </>
      )}
      {authorization && (
        <>
          <small role="status">
            Choose the account that owns this library in the {libraryName} window.
          </small>
          <button className="outline" onClick={() => authorization.abort()}>
            Cancel sign-in
          </button>
        </>
      )}
      <div className="syncControls">
        <select
          aria-label="Sync interval"
          value={state.minutes}
          onChange={(e) => setSyncInterval(Number(e.target.value))}
        >
          {[1, 5, 15, 30, 60].map((m) => (
            <option key={m} value={m}>
              {m === 1 ? 'Every minute' : m === 60 ? 'Every hour' : 'Every ' + m + ' minutes'}
            </option>
          ))}
        </select>
        <button
          className="primary"
          disabled={busy || state.running || state.paused}
          onClick={() => run(syncNow)}
        >
          <RefreshCw className={state.running ? 'spin' : ''} />
          Sync now
        </button>
      </div>
      {items.length > 0 && (
        <details className="localCopies">
          <summary>
            <FolderPlus />
            Copy local projects here
          </summary>
          <small>
            Selected projects become independent synced copies. The originals stay in the local library.
          </small>
          <div>
            {items.map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={picked.includes(p.id)}
                  onChange={(e) =>
                    pick(e.target.checked ? [...picked, p.id] : picked.filter((id) => id !== p.id))
                  }
                />
                <span>{p.name}</span>
              </label>
            ))}
          </div>
          <button
            className="outline"
            disabled={busy || !picked.length}
            onClick={() =>
              run(async () => {
                await copyLocal(picked)
                pick([])
                say('Copied to this library.')
              })
            }
          >
            <Check /> Copy selected {picked.length || ''}
          </button>
        </details>
      )}
      <small>
        Sync runs while Leafset is open. Changes save here first. Disconnecting keeps the drive files and
        the offline copy {appPlatform ? 'on this device' : 'in this browser'}.
      </small>
      <button className="outline" disabled={busy || state.running} onClick={() => run(leaveLibrary)}>
        <LogOut /> Disconnect and return to local
      </button>
      {note && <small role="status">{note}</small>}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
