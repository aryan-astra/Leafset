import { useState, useEffect, useRef } from 'react'
import { Cloud, FolderOpen, LogOut, ArrowDownToLine, ArrowUpFromLine, RefreshCw } from 'lucide-react'
import { Authorize } from './Connections'
import { compress, importCopy } from './copies'
import { api } from './changes'
import { demo } from './mode'
import { hosted } from './hosted'
import { DeviceLink, useDevice } from './DeviceLink'
import type { Project } from './project'
import { storedProject } from './storage'
import {
  copyName,
  connection,
  destinationName,
  folderPermission,
  forgetBackupDestination,
  listBackups,
  needsReconnect,
  readBackup,
  saveBackup,
  type CloudService,
  type Destination,
  type Entry,
  type Folder,
} from './backupDestinations'
import {
  backupIntervals,
  disableBackups,
  enableBackups,
  pauseConnection,
  useBackupStatus,
} from './backgroundBackup'

export { destinationName, type Destination } from './backupDestinations'

function CloudToken({
  provider,
  onConnect,
}: {
  provider: CloudService
  onConnect: (value: Destination) => void
}) {
  const token = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [busy, wait] = useState(false)
  async function add() {
    const key = token.current?.value.trim()
    if (token.current) token.current.value = ''
    wait(true)
    setError('')
    try {
      onConnect({ cloud: await api('cloud-connect', { provider, key }) })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      wait(false)
    }
  }
  if (demo) return <small>Direct connections require the local Leafset server.</small>
  return (
    <div className="connectStack">
      <small>
        {provider === 'Dropbox'
          ? 'Use your App Folder access token with files.metadata.read, files.content.read and files.content.write.'
          : 'Use a delegated Microsoft Graph access token from your app with Files.ReadWrite.AppFolder access.'}{' '}
        Reconnect when the token expires.
      </small>
      <label>
        {provider} access token
        <input
          ref={token}
          disabled={busy}
          type="password"
          autoComplete="off"
          spellCheck={false}
          maxLength={8192}
        />
      </label>
      <button className="outline" disabled={busy} onClick={add}>
        {busy ? 'Connecting…' : 'Connect ' + provider}
      </button>
      {error && <small role="alert">{error}</small>}
    </div>
  )
}

export function StoragePanel({
  projects,
  selected,
  target,
  setTarget,
  reload,
}: {
  projects: Project[]
  selected?: string
  target?: Destination
  setTarget: (d?: Destination) => void
  reload: () => Promise<void>
}) {
  const linked = useDevice('storage')
  const [source, pick] = useState(selected || projects[0]?.id)
  const [entries, list] = useState<Entry[]>([]),
    [file, choose] = useState(''),
    [page, next] = useState('')
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [note, say] = useState('')
  const backupStatus = useBackupStatus()
  const plan = backupStatus.plan
  const [interval, setIntervalMinutes] = useState(plan?.minutes ?? 5)
  const remembered = plan?.destination
  const savedFolder = remembered && 'folder' in remembered ? remembered.folder : undefined
  const savedName = remembered && ('folder' in remembered ? remembered.folder.name : remembered.service)
  const label = target ? destinationName(target) : ''
  const p = projects.find((item) => item.id === source) || projects[0]
  const picker = (
    window as Window & { showDirectoryPicker?: (o: { mode: 'readwrite' }) => Promise<Folder> }
  ).showDirectoryPicker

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
  async function refresh(cursor = '') {
    if (!target) return
    const { files, nextPageToken } = await listBackups(target, cursor)
    if (!cursor) choose((old) => (files.some((entry) => entry.id === old) ? old : files[0]?.id || ''))
    list((old) => (cursor ? [...old, ...files] : files))
    next(nextPageToken || '')
  }
  useEffect(() => {
    if (target) void run(() => refresh())
  }, [target])
  useEffect(() => {
    if (target && plan?.lastSaved && label === savedName) void refresh().catch(() => {})
  }, [plan?.lastSaved])
  useEffect(() => {
    if (plan?.minutes) setIntervalMinutes(plan.minutes)
  }, [plan?.minutes])
  async function save() {
    if (!target || !p) return
    if ('folder' in target && !(await folderPermission(target.folder, true)))
      throw Error('Folder access was denied.')
    const current = await storedProject(p.id)
    if (!current) throw Error('This project is unavailable.')
    const bytes = await compress(current)
    const name = copyName(current.name, Date.now(), crypto.randomUUID().slice(0, 8))
    await saveBackup(target, name, bytes)
    say('Saved ' + name)
    await refresh()
  }
  async function restore() {
    const entry = entries.find((e) => e.id === file)
    if (!target || !entry) return
    const bytes = await readBackup(target, entry)
    const name = await importCopy(bytes, entry.name)
    await reload()
    say('Added ' + name + ' to Projects.')
  }
  function disconnect() {
    return run(async () => {
      if (!target) return
      await disableBackups()
      await forgetBackupDestination(target)
      setTarget()
      list([])
      next('')
    })
  }
  const reconnect =
    target &&
    !('folder' in target) &&
    (connection(target).expires <= Date.now() ||
      needsReconnect(error) ||
      (plan && !backupStatus.connected && label === savedName && needsReconnect(plan.error || '')))

  return (
    <div className="connectStack">
      {!target ? (
        <>
          <p>Projects save in this browser. Connect storage to save or restore ZIP backups.</p>
          {savedFolder && (
            <button
              className="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (!(await folderPermission(savedFolder, true)))
                    throw Error('Folder access was denied.')
                  setTarget({ folder: savedFolder })
                })
              }
            >
              <FolderOpen />
              Allow access to {savedFolder.name}
            </button>
          )}
          <button
            className="outline"
            disabled={busy || !picker}
            onClick={() =>
              run(async () => {
                if (picker) setTarget({ folder: await picker.call(window, { mode: 'readwrite' }) })
              })
            }
          >
            <FolderOpen /> Choose folder
          </button>
          <small>
            {picker
              ? 'Choose a local folder or a folder synced by Google Drive, OneDrive, iCloud, Dropbox, Nextcloud or another desktop sync app.'
              : 'This browser cannot connect to folders. You can still use Import and Export.'}
          </small>
          <details>
            <summary>
              <Cloud /> Google Drive
            </summary>
            {hosted && !linked ? (
              <DeviceLink kind="storage" label="Connect to use Google Drive" />
            ) : (
              <Authorize provider="Drive" done={(drive) => setTarget({ drive })} />
            )}
          </details>
          {(['Dropbox', 'OneDrive'] as const).map((provider) => (
            <details key={provider}>
              <summary>
                <Cloud /> {provider}
              </summary>
              {hosted && !linked ? (
                <DeviceLink kind="storage" label={'Connect to use ' + provider} />
              ) : (
                <CloudToken provider={provider} onConnect={setTarget} />
              )}
            </details>
          ))}
        </>
      ) : (
        <>
          <div className="row">
            <strong className="fill">{label}</strong>
            {reconnect && (
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    pauseConnection(target)
                    await forgetBackupDestination(target).catch(() => {})
                    setTarget()
                    list([])
                    next('')
                    warn('')
                  })
                }
              >
                Reconnect
              </button>
            )}
            <button disabled={busy} onClick={disconnect}>
              <LogOut /> Disconnect
            </button>
          </div>
          {p && (
            <>
              <label>
                Project
                <select value={p.id} onChange={(e) => pick(e.target.value)}>
                  {projects.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary" disabled={busy} onClick={() => run(save)}>
                <ArrowUpFromLine /> Save a copy{' '}
                {'folder' in target ? 'to folder' : 'drive' in target ? 'to Drive' : 'to ' + label}
              </button>
            </>
          )}
          <div className="row">
            <span className="fill">Restore a ZIP</span>
            <button aria-label="Refresh backups" disabled={busy} onClick={() => run(() => refresh())}>
              <RefreshCw />
            </button>
          </div>
          {entries.length ? (
            <>
              <select aria-label="Backup" value={file} onChange={(e) => choose(e.target.value)}>
                {entries.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <button className="outline" disabled={busy || !file} onClick={() => run(restore)}>
                <ArrowDownToLine /> Restore as new project
              </button>
            </>
          ) : (
            <small>{page ? 'No ZIPs on this page' : 'No ZIPs found'}</small>
          )}
          {page && (
            <button disabled={busy} onClick={() => run(() => refresh(page))}>
              Load more
            </button>
          )}
          <details open={plan ? true : undefined}>
            <summary>Automatic backups</summary>
            <div className="connectStack">
              <small>
                While Leafset is open, changed projects in this browser, including local copies of shared
                projects, are copied to {label}. Each ZIP contains only the source files, project name
                and build settings. Closing the tab can interrupt a backup.
              </small>
              <label>
                Backup interval
                <select value={interval} onChange={(e) => setIntervalMinutes(Number(e.target.value))}>
                  {backupIntervals.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes < 60
                        ? `${minutes} minute${minutes === 1 ? '' : 's'}`
                        : `${minutes / 60} hour${minutes === 60 ? '' : 's'}`}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="outline"
                disabled={busy}
                onClick={() => run(() => enableBackups(target, interval))}
              >
                {plan && backupStatus.connected && savedName === label
                  ? 'Apply interval'
                  : plan && savedName === label
                    ? 'Resume automatic backups'
                    : 'Enable automatic backups'}
              </button>
            </div>
          </details>
        </>
      )}
      {plan && (
        <>
          <small role="status">
            {backupStatus.running
              ? `Backing up to ${savedName}…`
              : !backupStatus.connected
                ? `Automatic backups are paused. Reconnect ${savedName} and resume.`
                : `Automatic backups every ${plan.minutes} min to ${savedName}.`}
            {plan.lastSaved && ' Last copy saved ' + new Date(plan.lastSaved).toLocaleString() + '.'}
          </small>
          {plan.error && (
            <small role="alert">
              {plan.error} {backupStatus.connected && 'Leafset retries while open.'}
            </small>
          )}
          <button className="outline" disabled={busy} onClick={() => run(disableBackups)}>
            Turn off automatic backups
          </button>
        </>
      )}
      {backupStatus.error && <small role="alert">{backupStatus.error}</small>}
      {busy && <small role="status">Working…</small>}
      {note && <small role="status">{note}</small>}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
