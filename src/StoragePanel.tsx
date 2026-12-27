import { useState, useEffect, useRef } from 'react'
import { FolderOpen, LogOut, ArrowDownToLine, ArrowUpFromLine, RefreshCw } from 'lucide-react'
import { Authorize } from './Connections'
import { compress, importCopy } from './copies'
import { api } from './changes'
import { demo } from './mode'
import { android, hosted } from './hosted'
import { chooseAndroidFolder, disconnectAndroidFolder } from './androidDrive'
import { DeviceLink, useDevice } from './DeviceLink'
import type { Project } from './project'
import { flushLeafsetProjects, storedProject } from './storage'
import { SyncPanel } from './SyncPanel'
import { profile, connectFolder, switchLibrary } from './libraryProfile'
import { availableProviders, cloudNames, connectCloud, type Provider } from './cloudDrive'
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
  disconnectBackups,
  enableBackups,
  matchesBackupTarget,
  pauseConnection,
  useBackupStatus,
} from './backgroundBackup'

export { destinationName, type Destination } from './backupDestinations'

const services = Object.values(cloudNames)
type Service = (typeof services)[number]
function ServiceIcon({ service }: { service: Service }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" stroke="none">
      {service === 'Google Drive' ? (
        <>
          <path d="M8.2 3h7.5l6.6 11.4h-7.5z" />
          <path opacity=".79" d="M7.6 4 1 15.4 4.7 22l6.7-11.5z" />
          <path opacity=".59" d="M9.7 15.5H23L19.3 22H6z" />
        </>
      ) : (
        <path d="m6.1 2 5.8 3.8-5.8 3.8L.3 5.8zm11.8 0 5.8 3.8-5.8 3.8-5.8-3.8zM6.1 9.9l5.8 3.8-5.8 3.8-5.8-3.8zm11.8 0 5.8 3.8-5.8 3.8-5.8-3.8zM12 14.7l5.8 3.8-5.8 3.8-5.8-3.8z" />
      )}
    </svg>
  )
}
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
        Use an App Folder token with files.metadata.read, files.content.read and files.content.write.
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
  projects: Pick<Project, 'id' | 'name'>[]
  selected?: string
  target?: Destination
  setTarget: (d?: Destination) => void
  reload: () => Promise<void>
}) {
  const linked = useDevice('storage')
  const [authorization, setAuthorization] = useState<{ name: Service; request: AbortController }>()
  useEffect(() => () => authorization?.request.abort(), [authorization])
  const [service, selectService] = useState<Service>()
  const [ready, providers] = useState<Provider[] | null>(demo ? [] : null)
  const [manual, setManual] = useState<Service>('Google Drive')
  const [unreachable, lost] = useState(false)
  function checkProviders() {
    providers(null)
    lost(false)
    return availableProviders()
      .then((ids) => {
        providers(ids)
        selectService(undefined)
      })
      .catch(() => {
        providers([])
        lost(true)
      })
  }
  useEffect(() => {
    if (!android && !demo && !profile) void checkProviders()
  }, [])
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
  const [match, setMatch] = useState<{ id: string; target: Destination }>()
  const sameDestination = !!match && match.id === plan?.id && match.target === target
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
    if (!target || !plan) return
    let live = true
    void matchesBackupTarget(plan, target).then((same) => {
      if (live) setMatch(same ? { id: plan.id, target } : undefined)
    })
    return () => {
      live = false
    }
  }, [target, plan, backupStatus.connected])
  useEffect(() => {
    if (sameDestination && plan?.lastSaved) void refresh().catch(() => {})
  }, [plan?.lastSaved, sameDestination])
  useEffect(() => {
    if (plan?.minutes) setIntervalMinutes(plan.minutes)
  }, [plan?.minutes])
  async function save() {
    if (!target || !p) return
    if ('folder' in target && !(await folderPermission(target.folder, true)))
      throw Error('Folder access was denied.')
    if (!(await flushLeafsetProjects()))
      throw Error('Save your latest edits before copying this project.')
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
      await disconnectBackups(target)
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
      (sameDestination && !backupStatus.connected && needsReconnect(plan?.error || '')))

  if (profile) return <SyncPanel />
  if (android)
    return (
      <div className="connectStack">
        <strong>Sync across devices</strong>
        <small>
          Choose a private folder that another app keeps in sync across your devices. Leafset will use a
          Leafset subfolder for project versions, comments, stars and display settings.
        </small>
        <small>Local projects stay here until you choose which ones to copy.</small>
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (!(await flushLeafsetProjects()))
                throw Error('Save your latest edits before switching libraries.')
              const folder = await chooseAndroidFolder()
              try {
                if (!(await flushLeafsetProjects()))
                  throw Error('Save your latest edits before switching libraries.')
                await switchLibrary(folder)
              } catch (error) {
                await disconnectAndroidFolder(folder.account).catch(() => {})
                throw error
              }
            })
          }
        >
          <FolderOpen /> Choose a sync folder
        </button>
        <small>For a one-time copy, export a project ZIP from Projects.</small>
        {error && <small role="alert">{error}</small>}
      </div>
    )
  const select = (name: Service) => {
    warn('')
    const id = ready?.find((id) => cloudNames[id] === name)
    if (!id) {
      selectService(name === service ? undefined : name)
      return
    }
    selectService(undefined)
    const request = new AbortController()
    setAuthorization({ name, request })
    void run(async () => {
      try {
        await switchLibrary(await connectCloud(id, '', request.signal))
      } finally {
        setAuthorization(undefined)
      }
    })
  }
  return (
    <div className="connectStack">
      {!target ? (
        <>
          <strong>Sync across devices</strong>
          <small>
            Use your own account on each device. Local projects stay here until you choose which to copy.
          </small>
          <div className="storageServices" role="group" aria-label="Cloud storage">
            {services.map((name) => {
              const direct = ready?.some((id) => cloudNames[id] === name)
              const action = !ready
                ? 'Checking…'
                : direct
                  ? 'Connect'
                  : picker && !demo
                    ? 'Via folder'
                    : 'Unavailable'
              return (
                <button
                  key={name}
                  type="button"
                  disabled={busy || ready === null}
                  aria-label={name}
                  aria-description={action}
                  aria-expanded={direct ? undefined : name === service}
                  onClick={() => select(name)}
                >
                  <ServiceIcon service={name} />
                  <span>
                    {name}
                    <small>
                      {action}
                      {hosted && direct && name === 'Dropbox' && ' · Beta'}
                    </small>
                  </span>
                </button>
              )
            })}
          </div>
          {service && (
            <div className="servicePanel connectStack" key={service}>
              <small role="status">
                {unreachable && 'Couldn’t reach the sign-in service. '}
                {picker && !demo
                  ? 'Choose a private folder synced by ' +
                    service +
                    ' on this device. Leafset will create its own subfolder.'
                  : 'Direct sign-in is unavailable. You can still import or export project ZIPs.'}
              </small>
              {picker && !demo && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      const folder = await picker.call(window, { mode: 'readwrite' })
                      await switchLibrary(await connectFolder(folder))
                    })
                  }
                >
                  <FolderOpen />
                  Choose {service} folder
                </button>
              )}
              {!demo && (
                <button disabled={busy} onClick={checkProviders}>
                  <RefreshCw /> Check again
                </button>
              )}
            </div>
          )}
          {authorization && (
            <>
              <small role="status">Finish signing in to {authorization.name} in the other window.</small>
              <button className="outline" onClick={() => authorization.request.abort()}>
                Cancel sign-in
              </button>
            </>
          )}
          {!authorization && !service && (
            <small>
              Leafset syncs files, comments, stars and display settings in a private Leafset folder. Each
              changed project creates a new ZIP.
            </small>
          )}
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
          {!demo && (
            <details className="manualBackup">
              <summary>Manual backup options</summary>
              <div className="connectStack">
                <label>
                  Backup service
                  <select value={manual} onChange={(e) => setManual(e.target.value as Service)}>
                    {services.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                {hosted && !linked ? (
                  <DeviceLink kind="storage" label={'Connect to use ' + manual} />
                ) : manual === 'Google Drive' ? (
                  <Authorize provider="Drive" done={(drive) => setTarget({ drive })} />
                ) : (
                  <CloudToken key={manual} provider={manual} onConnect={(cloud) => setTarget(cloud)} />
                )}
              </div>
            </details>
          )}
          {!service && (
            <small>
              {picker
                ? 'For ZIP backups or a folder synced by iCloud, Nextcloud or another app.'
                : 'Folder access is unavailable in this browser.'}
            </small>
          )}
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
          {'folder' in target && !demo && (
            <div className="connectStack">
              <small>
                Choose this same private folder on each device. Leafset will sync a separate library in
                its Leafset subfolder, including comments and display preferences.
              </small>
              <button
                className="primary"
                disabled={busy}
                onClick={() => run(async () => switchLibrary(await connectFolder(target.folder)))}
              >
                Use for device sync
              </button>
            </div>
          )}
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
                {sameDestination && backupStatus.connected
                  ? 'Apply interval'
                  : sameDestination
                    ? 'Resume automatic backups'
                    : plan
                      ? 'Replace backup destination'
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
            {target &&
              !sameDestination &&
              ' The current schedule is for a different destination or connection.'}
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
      {busy && !authorization && <small role="status">Working…</small>}
      {note && <small role="status">{note}</small>}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
