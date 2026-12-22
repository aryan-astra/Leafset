import { Paper } from './Paper'
import { Actions } from './Actions'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  X,
  FileText,
  HardDrive,
  Check,
  FolderOpen,
  FolderArchive,
  Files as Stack,
  Plus,
  ArrowUpFromLine,
  SlidersHorizontal,
  Search,
  LayoutGrid,
  List,
  Trash2,
  Copy,
  Pencil,
  Download,
  ArrowRight,
} from 'lucide-react'
import { project, mainCandidates, type Project, type Files } from './project'
import { templates } from './templates'
import { pack, readImport, flattenRoot } from './archive'
import { download, persist } from './storage'
import { Brand } from './brand/Brand'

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
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-label={title}
    >
      <div className="dialogBody">
        <div className="row">
          <h2>{title}</h2>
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
type LibraryProps = {
  projects: Project[]
  open: (p: Project) => void
  reload: () => Promise<void>
  settings: () => void
  home: () => void
}
export function Library({ projects, open, reload, settings, home }: LibraryProps) {
  const [dialog, show] = useState('')
  const [name, rename] = useState('')
  const [template, choose] = useState('Blank document')
  const [files, load] = useState<Files>({})
  const [main, entry] = useState('')
  const [selected, pick] = useState<Project>()
  const [query, filter] = useState('')
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [grid, view] = useState(localStorage.view === 'grid')
  const [sort, order] = useState('Last edited')
  const file = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null)
  const shown = projects
    .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) =>
      sort === 'Name'
        ? a.name.localeCompare(b.name)
        : sort === 'Created'
          ? b.created - a.created
          : b.updated - a.updated,
    )
  function start(d: string) {
    show(d)
    fail('')
    rename('')
    load({})
    entry('')
    choose('Blank document')
  }
  async function run(work: () => Promise<void>) {
    if (busy) return
    wait(true)
    fail('')
    try {
      await work()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function importFiles(list: File[], dir = false) {
    if (!list.length) return
    void run(async () => {
      const incoming = flattenRoot(await readImport(list, dir))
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
      open(p)
    })
  }
  function update(action: 'delete' | 'duplicate' | 'rename', p = selected!) {
    void run(async () => {
      if (action === 'duplicate')
        await persist({ ...project(p.name + ' copy', p.files, p.main), engine: p.engine })
      if (action === 'delete') {
        await persist(p, true)
        localStorage.removeItem('cover:' + p.id)
      }
      if (action === 'rename')
        await persist({ ...p, name: name.trim(), updated: Date.now(), revision: p.revision + 1 })
      await reload()
      start('')
    })
  }
  const [dragging, drag] = useState(false)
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
        if (e.dataTransfer.types.includes('Files')) drag(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) drag(false)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        drag(false)
        start('Import')
        importFiles([...e.dataTransfer.files])
      }}
    >
      <header>
        <button onClick={home} aria-label="Leafset">
          <Brand />
        </button>
        <span className="crumb">Projects</span>
        <span className="fill" />
        <span className="device wide" title="Projects are saved in this browser">
          <HardDrive />
          On this device
        </span>
        <button title="Settings" onClick={settings} aria-label="Settings">
          <SlidersHorizontal /> <span className="wide">Settings</span>
        </button>
      </header>
      <main className={projects.length ? 'shelf' : 'shelf fresh'}>
        <div className="row shelfTitle">
          <h1>{projects.length ? 'Projects' : 'Start your first project'}</h1>
          {projects.length > 0 && <small className="count">{projects.length}</small>}
          <span className="fill" />
          {projects.length > 0 && (
            <button className="outline" onClick={() => start('Import')}>
              <ArrowUpFromLine />
              Import
            </button>
          )}
          <button
            className="primary"
            aria-label={projects.length ? 'New project' : 'Create project'}
            onClick={() => start('New project')}
          >
            <Plus />
            <span>
              {projects.length ? 'New' : 'Create'}
              <span className="wide"> project</span>
            </span>
          </button>
        </div>
        {!projects.length ? (
          <div className="empty">
            <h2>Choose a template</h2>
            {starters(false)}
            <button className="dropzone" aria-label="Import" onClick={() => start('Import')}>
              <ArrowUpFromLine />
              <span>
                <strong>Import an existing project</strong>
                <small>Drop a ZIP, LaTeX files or a PDF here</small>
              </span>
              <span className="browse">Browse files</span>
            </button>
          </div>
        ) : (
          <>
            <div className="row shelfTools">
              <label className="row search">
                <Search />
                <input
                  aria-label="Find a project"
                  placeholder="Search projects"
                  type="search"
                  value={query}
                  onChange={(e) => filter(e.target.value)}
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
                      localStorage.view = i ? 'grid' : 'list'
                    }}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
            </div>
            <div className="scroll">
              {!grid && shown.length > 0 && (
                <div className="columnHead">
                  <span>Name</span>
                  <span>Files</span>
                  <span>Created</span>
                  <span>Last edited</span>
                </div>
              )}
              <div key={String(grid)} className={grid ? 'gallery' : 'list'}>
                {shown.map((p) => {
                  const cover = localStorage.getItem('cover:' + p.id)
                  const date = (n: number) =>
                    new Date(n).toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  return (
                    <div key={p.id} className="project">
                      <button className="openProject" title={p.name} onClick={() => open(p)}>
                        <div className="cover">
                          {cover ? <img alt="" src={cover} /> : <Paper name="project" title={p.name} />}
                        </div>
                        <div className="meta">
                          <strong>{p.name}</strong>
                          <small className="shortMeta">
                            {Object.keys(p.files).length}{' '}
                            {Object.keys(p.files).length === 1 ? 'file' : 'files'} · {date(p.updated)}
                          </small>
                        </div>
                        {!grid && (
                          <>
                            <small className="tableCell">{Object.keys(p.files).length}</small>
                            <small className="tableCell">{date(p.created)}</small>
                            <small className="tableCell">{date(p.updated)}</small>
                          </>
                        )}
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
                          { name: 'Duplicate', icon: <Copy />, run: () => update('duplicate', p) },
                          { name: 'Export source ZIP', icon: <Download />, run: () => zipProject(p) },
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
                    <p>No matching projects</p>
                    <button className="outline" onClick={() => filter('')}>
                      Clear search
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
        <p className="localNote">Saved in this browser · Export a ZIP to keep a backup</p>
      </main>
      {(dialog || error) && (
        <Modal title={dialog || 'Project'} close={() => start('')}>
          {dialog === 'Import' && (
            <div className="choices">
              <p>Choose a source or drop files here.</p>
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
              <small>
                Up to 500 files and 48 MB expanded. A PDF opens alongside an editable document.
              </small>
            </div>
          )}
          {dialog === 'Delete project' && (
            <>
              <p>Remove {selected?.name} and its local history from this browser?</p>
              <button className="danger" onClick={() => update('delete')}>
                Delete permanently
              </button>
            </>
          )}
          {['New project', 'Rename project', 'Import project'].includes(dialog) && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (dialog === 'Rename project') update('rename')
                else create()
              }}
            >
              <label>
                Project name
                <input
                  autoFocus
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
              <button
                className="primary submit"
                disabled={busy || (dialog === 'Rename project' && !name.trim())}
              >
                {dialog === 'New project'
                  ? 'Create project'
                  : dialog === 'Rename project'
                    ? 'Save'
                    : 'Open project'}{' '}
                <ArrowRight />
              </button>
            </form>
          )}
          {busy && <p>Reading project…</p>}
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
