import { useState, useEffect } from 'react'
import { Cloud, FolderOpen, LogOut, ArrowDownToLine, ArrowUpFromLine, RefreshCw } from 'lucide-react'
import { Authorize } from './Connections'
import { maxBackup } from './backup'
import { compress, importCopy } from './copies'
import { api } from './changes'
import type { Project } from './project'
import type { Link } from './routing'
type Folder = FileSystemDirectoryHandle & { values: () => AsyncIterable<FileSystemHandle> }
type Entry = { name: string; id: string; size?: number }
export type Destination = { folder: Folder } | { drive: Link }
function encode(bytes: Uint8Array) {
  let str = ''
  for (let i = 0; i < bytes.length; i += 24576)
    str += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)))
  return str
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
  const [source, pick] = useState(selected || projects[0]?.id)
  const [entries, list] = useState<Entry[]>([]),
    [file, choose] = useState(''),
    [page, next] = useState('')
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [note, say] = useState('')
  const folder = target && 'folder' in target ? target.folder : undefined
  const credential = target && 'drive' in target ? target.drive.credential : undefined
  const p = projects.find((p) => p.id === source)
  const picker = (window as Window & { showDirectoryPicker?: (o: { mode: string }) => Promise<Folder> })
    .showDirectoryPicker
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
    const items: Entry[] = []
    let token = ''
    if (folder) {
      for await (const f of folder.values())
        if (f.kind === 'file' && /\.zip$/i.test(f.name)) items.push({ id: f.name, name: f.name })
      items.sort((a, b) => b.name.localeCompare(a.name))
    } else if (credential) {
      const data = await api('drive-list', { credential, page: cursor })
      items.push(...data.files)
      token = data.nextPageToken || ''
    }
    if (!cursor) choose(items[0]?.id || '')
    list((old) => (cursor ? [...old, ...items] : items))
    next(token)
  }
  useEffect(() => {
    if (target) void run(() => refresh())
  }, [target])
  async function save() {
    if (!p) return
    const bytes = await compress(p)
    const safe = p.name.replace(/[^\p{L}\p{N} _-]/gu, '-').slice(0, 64)
    const name =
      new Date().toISOString().replace(/[:.]/g, '-') +
      ' ' +
      safe +
      ' ' +
      crypto.randomUUID().slice(0, 8) +
      '.zip'
    if (folder) {
      const handle = await folder.getFileHandle(name, { create: true })
      const stream = await handle.createWritable()
      try {
        await stream.write(Uint8Array.from(bytes))
        await stream.close()
      } catch (e) {
        await stream.abort().catch(() => {})
        throw e
      }
    } else await api('drive-save', { credential, bytes: encode(bytes), name, confirm: true })
    say('Saved ' + name)
    await refresh()
  }
  async function restore() {
    const entry = entries.find((e) => e.id === file)!
    let bytes
    if (folder) {
      const f = await (await folder.getFileHandle(file)).getFile()
      if (f.size > maxBackup) throw Error('Choose a ZIP under 48 MB.')
      bytes = new Uint8Array(await f.arrayBuffer())
    } else {
      if (Number(entry.size) > maxBackup) throw Error('Choose a ZIP under 48 MB.')
      const result = await api('drive-read', { credential, id: file })
      bytes = Uint8Array.from(atob(result.bytes), (c) => c.charCodeAt(0))
    }
    const name = await importCopy(bytes, entry.name)
    await reload()
    say('Added ' + name + ' to Projects.')
  }
  return (
    <div className="connectStack">
      {!target ? (
        <>
          <p>
            Projects save in this browser. Choose where to back up or restore a ZIP. Transfers are
            manual.
          </p>
          <button
            className="outline"
            disabled={busy || !picker}
            onClick={() =>
              run(async () => {
                if (picker) setTarget({ folder: await picker.call(window, { mode: 'readwrite' }) })
              })
            }
          >
            <FolderOpen />
            Choose folder
          </button>
          <small>
            {picker
              ? 'Select a local folder or a synced Google Drive, OneDrive, iCloud or Dropbox folder.'
              : 'Folder access needs a compatible desktop browser. You can also use Import and Export.'}
          </small>
          <details>
            <summary>
              <Cloud /> Google Drive
            </summary>
            <Authorize provider="Drive" done={(drive) => setTarget({ drive })} />
          </details>
        </>
      ) : (
        <>
          <div className="row">
            <strong className="fill">{folder?.name || 'Google Drive'}</strong>
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (credential) await api('forget', { credential })
                  setTarget()
                  list([])
                  next('')
                })
              }
            >
              <LogOut />
              Disconnect
            </button>
          </div>
          {projects.length > 0 && (
            <>
              <label>
                Project
                <select value={source} onChange={(e) => pick(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                Include all {Object.keys(p?.files || {}).length} project files and build settings.
                History, chats and comments stay here.
              </small>
              <button className="primary" disabled={!p || busy} onClick={() => run(save)}>
                <ArrowUpFromLine />
                Save a copy {folder ? 'to folder' : 'to Drive'}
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
              {page && (
                <button disabled={busy} onClick={() => run(() => refresh(page))}>
                  Load more
                </button>
              )}
              <button className="outline" disabled={busy || !file} onClick={() => run(restore)}>
                <ArrowDownToLine />
                Restore as new project
              </button>
            </>
          ) : (
            <small>No ZIPs found</small>
          )}
        </>
      )}
      {busy && <small role="status">Working…</small>}
      {note && <small role="status">{note}</small>}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
