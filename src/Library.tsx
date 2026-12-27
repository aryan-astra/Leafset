import { DiagnosticsNotice } from './DiagnosticsSettings'
import { SyncIndicator } from './SyncPanel'
import { scope } from './libraryProfile'
import { android, appPlatform, hosted } from './hosted'
import { record } from './diagnostics'
import { Hanami } from './Hanami'
import { lazy, Suspense } from 'react'
import { HardDrive, KeyRound, Cable } from 'lucide-react'
import { useProjectSelection } from './useProjectSelection'
import { AccountButton, RailHandle } from './Navigation'
import type { Account } from './main'
import { Paper } from './Paper'
import { Actions } from './Actions'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  X,
  ListChecks,
  SquareCheck,
  SquareMinus,
  Square,
  StarOff,
  Settings2,
  Settings,
  ScanText,
  Mic,
  FolderPlus,
  FileTerminal,
  History,
  BookOpen,
  Users,
  MessageSquare,
  MessageSquarePlus,
  FilePlus2,
  ShieldCheck,
  ScrollText,
  CloudUpload,
  type LucideIcon,
  Star,
  FolderClosed,
  PanelsTopLeft,
  FileText,
  Check,
  FolderOpen,
  FolderArchive,
  Files as Stack,
  Plus,
  ArrowUpFromLine,
  Search,
  LayoutGrid,
  List,
  Trash2,
  Copy,
  Pencil,
  Download,
} from 'lucide-react'
import { project, mainCandidates, type Project, type Files } from './project'
import { templates } from './templates'
import { pack, readImport } from './archive'
import {
  download,
  loadProject,
  notifyProjectChange,
  persist,
  persistMany,
  watchProjects,
} from './storage'
import type { ProjectSummary } from './librarySchema'
import { Brand } from './brand/Brand'

const LivePanel = lazy(() => import('./LivePanel').then(({ LivePanel }) => ({ default: LivePanel })))
const symbols: Record<string, LucideIcon> = {
  Settings,
  Feedback: MessageSquarePlus,
  'Whiteboard to LaTeX': ScanText,
  'Voice & language': Mic,
  'Review what you share': ShieldCheck,
  'Build log': FileTerminal,
  'Project settings': Settings2,
  History,
  References: BookOpen,
  'Find literature': Search,
  'New project': FolderPlus,
  'New file': FilePlus2,
  Collaborate: Users,
  'Local agent': Cable,
  'Review agent edit': ShieldCheck,
  'Join live project': Users,
  Storage: HardDrive,
  'AI connections': KeyRound,
  'Connect ChatGPT': MessageSquare,
  'Connect Claude': MessageSquare,
  Comments: MessageSquare,
  'Rename file': Pencil,
  'Rename project': Pencil,
  'Delete project': Trash2,
  'Delete projects': Trash2,
  'Remove file': Trash2,
  Privacy: ShieldCheck,
  Terms: ScrollText,
  'Import project': FolderArchive,
  Import: ArrowUpFromLine,
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const Icon = symbols[title] ?? FileText
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-label={title}
    >
      <div className="dialogBody">
        <div className="row">
          <Icon />
          <h2>{title}</h2>
          {title === 'Settings' && <Hanami place="dialog" />}
          <span className="fill" />
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function zipProject(p: Project) {
  download(p.name + '.zip', pack(p.files), 'application/zip')
}
async function exportSelection(items: Project[]) {
  if (items.length === 1) return zipProject(items[0])
  const worker = new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module' })
  try {
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data.bytes))
      worker.onerror = () => reject(Error('Could not export these projects. Try a smaller selection.'))
      worker.postMessage(items.map(({ name, files }) => ({ name, files })))
    })
    download('Leafset projects.zip', bytes, 'application/zip')
  } finally {
    worker.terminate()
  }
}
type LibraryProps = {
  projects: ProjectSummary[]
  open: (p: Project) => void
  reload: () => Promise<void>
  account: Account
  home: () => void
}
export function Library({ projects, open, reload, account, home }: LibraryProps) {
  const [dialog, show] = useState('')
  const [name, rename] = useState('')
  const nameField = useRef<HTMLInputElement>(null)
  // The dialog must be open before its input can receive focus.
  useEffect(() => {
    nameField.current?.focus()
  }, [dialog])
  const [template, choose] = useState('Blank document')
  const [files, load] = useState<Files>({})
  const [main, entry] = useState('')
  const [selected, pick] = useState<ProjectSummary>()
  const [deleting, confirmDeletion] = useState<ProjectSummary[]>([])
  const [query, filter] = useState('')
  const [error, fail] = useState('')
  const [task, setTask] = useState<AbortController>()
  const busy = !!task
  function refresh() {
    void reload().catch(() => fail('Could not refresh projects. Reopen Projects to try again.'))
  }
  useEffect(() => watchProjects(refresh), [reload])
  const [grid, view] = useState(localStorage.getItem('projectLayout' + scope) === 'grid')
  useEffect(() => {
    const update = () => view(localStorage.getItem('projectLayout' + scope) === 'grid')
    window.addEventListener('leafset-display', update)
    return () => window.removeEventListener('leafset-display', update)
  }, [])
  const [sort, order] = useState('Last edited')
  const file = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null)
  const [section, navigate] = useState<'Projects' | 'Starred' | 'Templates'>('Projects')
  const [stars, mark] = useState(new Set<string>())
  useEffect(
    () =>
      mark(
        new Set(projects.filter((p) => localStorage.getItem('star:' + p.id + scope)).map((p) => p.id)),
      ),
    [projects],
  )
  function star(ids: string[], add: boolean) {
    const next = new Set(stars)
    for (const id of ids) {
      if (add) {
        localStorage.setItem('star:' + id + scope, '1')
        next.add(id)
      } else {
        localStorage.removeItem('star:' + id + scope)
        next.delete(id)
      }
    }
    mark(next)
    notifyProjectChange()
  }
  const first = !projects.length
  const term = query.trim().normalize().toLowerCase()
  const showcase = section === 'Templates' || (first && section === 'Projects' && !term)
  const matches = (value: string) => value.normalize().toLowerCase().includes(term)
  const fileMatches = new Map<string, string>()
  const shown = projects
    .filter((p) => {
      if (section === 'Starred' && !stars.has(p.id)) return false
      if (!term || matches(p.name)) return true
      const path = p.paths.find(matches)
      if (path) fileMatches.set(p.id, path)
      return !!path
    })
    .sort((a, b) =>
      sort === 'Name'
        ? a.name.localeCompare(b.name)
        : sort === 'Created'
          ? b.created - a.created
          : b.updated - a.updated,
    )
  const selection = useProjectSelection(shown, busy)
  const count = selection.items.length
  const unstar = !!count && selection.items.every((p) => stars.has(p.id))
  function start(d: string) {
    if (d && busy) return
    if (dialog === 'Import' && task) {
      // A pending file read can finish after the user has opened another dialog.
      task.abort()
      setTask(undefined)
    }
    if (!d) {
      confirmDeletion([])
      pick(undefined)
    }
    show(d)
    fail('')
    rename('')
    load({})
    entry('')
    choose('Blank document')
  }
  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (busy) return
    const current = new AbortController()
    setTask(current)
    fail('')
    try {
      await work(current.signal)
    } catch (e) {
      if (current.signal.aborted) return
      record('library', e)
      fail((e as Error).message)
    } finally {
      if (!current.signal.aborted) setTask(undefined)
    }
  }
  function importFiles(list: File[], dir = false) {
    if (!list.length) return
    void run(async (signal) => {
      const incoming = await readImport(list, dir, true)
      signal.throwIfAborted()
      const roots = mainCandidates(incoming)
      if (!roots.length) {
        if (!Object.keys(incoming).some((n) => /\.pdf$/i.test(n)))
          throw Error('Include a .tex document or a PDF to use as a reference.')
        incoming['main.tex'] = templates['Blank document']['main.tex']
        roots.push('main.tex')
      }
      rename(dir ? list[0].webkitRelativePath.split('/')[0] : list[0].name.replace(/\.[^.]+$/, ''))
      load(incoming)
      entry(roots[0])
      show('Import project')
    })
  }
  function create() {
    void run(async () => {
      const p = project(
        name || template,
        dialog === 'Import project' ? files : templates[template],
        main || 'main.tex',
      )
      await persist(p)
      show('')
      open(p)
    })
  }
  function openRow(row: ProjectSummary) {
    void run(async () => open(await loadProject(row)))
  }
  function batch(action: 'delete' | 'duplicate' | 'export' | 'star', items = selection.items) {
    if (!items.length) return
    void run(async () => {
      if (action === 'export') await exportSelection(await Promise.all(items.map(loadProject)))
      if (action === 'star')
        star(
          items.map((p) => p.id),
          !unstar,
        )
      if (action === 'duplicate') {
        const originals = await Promise.all(items.map(loadProject))
        await persistMany(
          originals.map((p) => ({ ...project(p.name + ' copy', p.files, p.main), engine: p.engine })),
        )
        await reload()
      }
      if (action === 'delete') {
        await persistMany(items, true)
        for (const p of items) {
          localStorage.removeItem('cover:' + p.id + scope)
          localStorage.removeItem('star:' + p.id + scope)
        }
        await reload()
      }
      selection.reset()
      start('')
    })
  }
  function renameProject(row: ProjectSummary) {
    void run(async () => {
      const p = await loadProject(row)
      await persist({ ...p, name: name.trim(), updated: Date.now(), revision: p.revision + 1 })
      await reload()
      start('')
    })
  }
  const [dragging, drag] = useState(false)
  const canDrop = !busy && (!dialog || dialog === 'Import')
  const starters = (inDialog: boolean) => (
    <div className="templateGrid">
      {Object.keys(templates).map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={inDialog ? template === t : undefined}
          className={inDialog && template === t ? 'chosen' : ''}
          onClick={() => {
            if (!inDialog) start('New project')
            choose(t)
          }}
        >
          <span className="specimen">
            <Paper name={t} />
            {inDialog && template === t && <Check className="chosenTick" />}
          </span>
          <span>{t}</span>
        </button>
      ))}
    </div>
  )
  return (
    <div
      className={'library screen' + (dragging ? ' dropping' : '')}
      onDragEnter={(e) => {
        if (canDrop && e.dataTransfer.types.includes('Files')) drag(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) drag(false)
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        drag(false)
        if (!canDrop || !e.dataTransfer.files.length) return
        start('Import')
        importFiles([...e.dataTransfer.files])
      }}
    >
      <header>
        <button onClick={home} aria-label="Leafset">
          <Brand />
        </button>
        <nav aria-label="Library">
          {(
            [
              ['Projects', FolderClosed],
              ['Starred', Star],
              ['Templates', PanelsTopLeft],
            ] as const
          ).map(([label, Icon]) => (
            <button
              key={label}
              aria-label={label}
              aria-pressed={section === label}
              title={label}
              onClick={() => {
                selection.reset()
                navigate(label)
                filter('')
                if (label !== 'Templates') refresh()
              }}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="recent">
          <h2>Recent</h2>
          {first && <small>Nothing opened yet</small>}
          {projects.slice(0, 6).map((p) => (
            <button key={p.id} title={p.name} onClick={() => openRow(p)}>
              <FileText />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
        <span className="fill" />
        <SyncIndicator open={account.storage} projects={projects} stars={stars} />
        <AccountButton account={account} />
      </header>
      <RailHandle />
      <main className={showcase ? 'shelf fresh' : 'shelf'}>
        <Hanami place="library" />
        <div className="libraryTools">
          <div className="row shelfTitle">
            <div className="projectHeading">
              <h1>{section}</h1>
              {section !== 'Templates' && !selection.active && (
                <span className="tally">{shown.length}</span>
              )}
              {selection.active && (
                <div role="group" className="batchBar" aria-label="Selected projects" aria-busy={busy}>
                  <strong aria-live="polite">{busy ? 'Working…' : count + ' selected'}</strong>
                  <i />
                  <button
                    disabled={busy || !count}
                    aria-label={unstar ? 'Unstar selected' : 'Star selected'}
                    title={unstar ? 'Unstar' : 'Star'}
                    onClick={() => batch('star')}
                  >
                    {unstar ? <StarOff /> : <Star />}
                    <span>{unstar ? 'Unstar' : 'Star'}</span>
                  </button>
                  <button
                    disabled={busy || !count}
                    aria-label="Duplicate selected"
                    title="Duplicate"
                    onClick={() => batch('duplicate')}
                  >
                    <Copy />
                    <span>Duplicate</span>
                  </button>
                  <button
                    disabled={busy || !count}
                    aria-label="Export selected"
                    title="Export source ZIPs"
                    onClick={() => batch('export')}
                  >
                    <Download />
                    <span>Export</span>
                  </button>
                  <button
                    disabled={busy || !count}
                    aria-label="Delete selected"
                    title="Delete"
                    className="danger"
                    onClick={() => {
                      confirmDeletion(selection.items)
                      start('Delete projects')
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                  <i />
                  <button
                    disabled={busy}
                    aria-label="Close selection"
                    title="Close selection"
                    onClick={selection.reset}
                  >
                    <X />
                  </button>
                </div>
              )}
            </div>
            <span className="fill" />
            <button className="outline" disabled={busy} onClick={() => start('Import')}>
              <ArrowUpFromLine />
              Import
            </button>
            <button
              className="primary"
              aria-label="New project"
              disabled={busy}
              onClick={() => start('New project')}
            >
              <Plus />
              New<span className="wide">project</span>
            </button>
          </div>
          {section !== 'Templates' && (
            <div className="row shelfTools">
              <label className="row search">
                <Search />
                <input
                  aria-label="Find a project"
                  placeholder="Search projects or files"
                  title="Find a project or file"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    selection.reset()
                    filter(e.target.value)
                  }}
                />
              </label>
              <span className="fill" />

              <select value={sort} onChange={(e) => order(e.target.value)} aria-label="Sort projects">
                {['Last edited', 'Created', 'Name'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <div className="switch row">
                {[List, LayoutGrid].map((Icon, i) => (
                  <button
                    key={i}
                    aria-pressed={grid === !!i}
                    aria-label={i ? 'Gallery' : 'List'}
                    onClick={() => {
                      view(!!i)
                      localStorage.setItem('projectLayout' + scope, i ? 'grid' : 'list')
                    }}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {showcase ? (
          <div className="empty">
            {section === 'Projects' && <h2>Start your first project</h2>}
            {starters(false)}
            <button
              className="dropzone"
              aria-label="Import an existing project"
              onClick={() => start('Import')}
            >
              <ArrowUpFromLine />
              <span>
                <strong>Import an existing project</strong>
                <small>Drop a ZIP, LaTeX files or a PDF here</small>
              </span>
              <span className="browse">Browse files</span>
            </button>
          </div>
        ) : (
          <div className={selection.active ? 'scroll selecting' : 'scroll'}>
            {(!grid || selection.active) && shown.length > 0 && (
              <div className={grid ? 'columnHead galleryHeading' : 'columnHead'}>
                {selection.active && (
                  <button
                    className="allProjects"
                    aria-label={selection.all ? 'Deselect all' : 'Select all'}
                    aria-pressed={selection.all}
                    disabled={busy}
                    title={selection.all ? 'Deselect all' : 'Select all'}
                    onClick={() => selection.selectAll(selection.all)}
                  >
                    {selection.all ? <SquareCheck /> : <SquareMinus />}
                  </button>
                )}
                <span>{grid ? 'Select all' : 'Name'}</span>
                {!grid && (
                  <>
                    <span>Files</span>
                    <span>Created</span>
                    <span>Last edited</span>
                  </>
                )}
              </div>
            )}
            <div key={String(grid)} className={grid ? 'gallery' : 'list'}>
              {shown.map((p) => {
                const cover = localStorage.getItem('cover:' + p.id + scope)
                const match = fileMatches.get(p.id)
                const date = (n: number) =>
                  new Date(n).toLocaleDateString(undefined, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                return (
                  <div key={p.id} className="project" data-picked={selection.has(p.id)}>
                    <button
                      className="openProject"
                      title={p.name}
                      aria-pressed={selection.active ? selection.has(p.id) : undefined}
                      onClick={(e) =>
                        selection.active || e.ctrlKey || e.metaKey || e.shiftKey
                          ? selection.toggle(p.id, e.shiftKey)
                          : openRow(p)
                      }
                    >
                      <div className="cover">
                        {cover ? <img alt="" src={cover} /> : <Paper name="project" title={p.name} />}
                      </div>
                      <div className="meta">
                        <strong>{p.name}</strong>
                        {match ? (
                          <small className="matchPath" title={match}>
                            {match}
                          </small>
                        ) : (
                          <small className="shortMeta">
                            {p.paths.length} {p.paths.length === 1 ? 'file' : 'files'} ·{' '}
                            {date(p.updated)}
                            {p.shared ? ' · Shared' : ''}
                          </small>
                        )}
                      </div>
                      {!grid && (
                        <>
                          <small className="tableCell">{p.paths.length}</small>
                          <small className="tableCell">{date(p.created)}</small>
                          <small className="tableCell">{date(p.updated)}</small>
                        </>
                      )}
                    </button>
                    <button
                      className="pickProject"
                      role="checkbox"
                      aria-label={'Select ' + p.name}
                      aria-checked={selection.has(p.id)}
                      onClick={(e) => selection.toggle(p.id, e.shiftKey)}
                    >
                      {selection.has(p.id) ? <SquareCheck /> : <Square />}
                    </button>
                    <button
                      className="star"
                      aria-pressed={stars.has(p.id)}
                      title={stars.has(p.id) ? 'Unstar project' : 'Star project'}
                      aria-label={'Star ' + p.name}
                      onClick={() => star([p.id], !stars.has(p.id))}
                    >
                      <Star />
                    </button>
                    <Actions
                      label={'Options for ' + p.name}
                      items={[
                        {
                          name: 'Rename',
                          icon: <Pencil />,
                          run: () => {
                            start('Rename project')
                            pick(p)
                            rename(p.name)
                          },
                        },
                        { name: 'Duplicate', icon: <Copy />, run: () => batch('duplicate', [p]) },
                        {
                          name: 'Select',
                          icon: <ListChecks />,
                          run: () => selection.toggle(p.id, false),
                        },
                        {
                          name: 'Export source ZIP',
                          icon: <Download />,
                          run: () => void run(async () => zipProject(await loadProject(p))),
                        },
                        {
                          name: 'Delete',
                          icon: <Trash2 />,
                          danger: true,
                          run: () => {
                            start('Delete project')
                            pick(p)
                          },
                        },
                      ]}
                    />
                  </div>
                )
              })}
              {!shown.length && (
                <div className="noMatch">
                  <p>{term ? 'No matching projects' : 'Star a project to keep it here.'}</p>
                  <button
                    className="outline"
                    onClick={() => {
                      if (term) filter('')
                      else navigate('Projects')
                    }}
                  >
                    {term ? 'Clear search' : 'All projects'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {hosted && !android && <DiagnosticsNotice />}
      </main>
      {(dialog || error) && (
        <Modal title={dialog || 'Project'} close={() => start('')}>
          {dialog === 'Join live project' && (
            <Suspense fallback={<p>Opening…</p>}>
              <LivePanel open={open} close={() => start('')} />
            </Suspense>
          )}
          {dialog === 'Import' && !busy && (
            <div className="choices">
              <div className="dropHint">
                <CloudUpload />
                Drop files here or choose below
              </div>
              <input
                ref={file}
                type="file"
                hidden
                multiple
                onChange={(e) => {
                  importFiles([...(e.target.files || [])])
                  e.target.value = ''
                }}
              />
              <input
                ref={folder}
                type="file"
                hidden
                multiple
                {...{ webkitdirectory: '' }}
                onChange={(e) => {
                  importFiles([...(e.target.files || [])], true)
                  e.target.value = ''
                }}
              />
              <button
                onClick={() => {
                  file.current!.accept = '.zip'
                  file.current!.click()
                }}
              >
                <FolderArchive />
                <span>Overleaf, Prism or Leafset ZIP</span>
              </button>
              <button onClick={() => folder.current?.click()}>
                <FolderOpen />
                Project folder
              </button>
              <button
                onClick={() => {
                  start('')
                  account.storage()
                }}
              >
                <HardDrive />
                Drive or backup folder
              </button>
              <button onClick={() => start('Join live project')}>
                <Users />
                Join live project
              </button>
              <button
                onClick={() => {
                  file.current!.accept = ''
                  file.current!.click()
                }}
              >
                <Stack />
                LaTeX files and supporting assets
              </button>
              <button
                onClick={() => {
                  file.current!.accept = '.pdf'
                  file.current!.click()
                }}
              >
                <FileText />
                PDF as a reference
              </button>
              <small>Up to 500 files · 48 MB after extraction</small>
            </div>
          )}
          {(dialog === 'Delete projects' || dialog === 'Delete project') &&
            (() => {
              // A refresh must never substitute a newer revision under an open confirmation.
              const targets = dialog === 'Delete project' ? [selected!] : deleting
              return (
                <>
                  <p>
                    Delete{' '}
                    {targets.length === 1
                      ? 'this project and its history'
                      : 'these ' + targets.length + ' projects and their histories'}{' '}
                    from this {appPlatform ? 'device' : 'browser'}?{' '}
                    {scope
                      ? 'Synced copies on other devices and in storage will remain.'
                      : 'This cannot be undone.'}
                  </p>
                  <ul className="deleteList">
                    {targets.map((p) => (
                      <li key={p.id}>
                        <FileText />
                        {p.name}
                      </li>
                    ))}
                  </ul>
                  <div className="formActions">
                    <button disabled={busy} onClick={() => start('')}>
                      Cancel
                    </button>
                    <button
                      disabled={busy}
                      className="danger confirmDelete"
                      onClick={() => batch('delete', targets)}
                    >
                      {busy ? 'Deleting…' : 'Delete permanently'}
                    </button>
                  </div>
                </>
              )
            })()}
          {['New project', 'Rename project', 'Import project'].includes(dialog) && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (dialog === 'Rename project') renameProject(selected!)
                else create()
              }}
            >
              <label>
                Project name
                <input
                  ref={nameField}
                  onFocus={(e) => e.target.select()}
                  maxLength={90}
                  value={name}
                  placeholder={template}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              {dialog === 'New project' && starters(true)}
              {dialog === 'Import project' && (
                <>
                  <label>
                    Main document
                    <select value={main} onChange={(e) => entry(e.target.value)}>
                      {Object.keys(files)
                        .filter((f) => /\.tex$/i.test(f))
                        .map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                    </select>
                  </label>
                  <p>{Object.keys(files).length} files · Check the main document before opening.</p>
                </>
              )}
              <div className="formActions">
                <button type="button" onClick={() => start('')}>
                  Cancel
                </button>
                <button
                  className="primary submit"
                  disabled={busy || (dialog === 'Rename project' && !name.trim())}
                >
                  {busy
                    ? dialog === 'New project'
                      ? 'Creating…'
                      : 'Saving…'
                    : dialog === 'New project'
                      ? 'Create project'
                      : dialog === 'Rename project'
                        ? 'Save'
                        : 'Open project'}
                </button>
              </div>
            </form>
          )}
          {busy && dialog === 'Import' && <p role="status">Reading project…</p>}
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
        </Modal>
      )}
    </div>
  )
}
