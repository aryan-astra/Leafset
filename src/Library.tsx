import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  X,
  FileText,
  GraduationCap,
  BriefcaseBusiness,
  File,
  FolderOpen,
  FolderArchive,
  Files as Stack,
  Plus,
  ArrowUpFromLine,
  SlidersHorizontal,
  Search,
  LayoutGrid,
  List,
  MoreHorizontal,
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
const icons = [File, GraduationCap, BriefcaseBusiness, FileText]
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
  function update(action: 'delete' | 'duplicate' | 'rename') {
    void run(async () => {
      const p = selected!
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
  return (
    <div
      className="library screen"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        start('Import')
        importFiles([...e.dataTransfer.files])
      }}
    >
      <header>
        <button className="brand" onClick={home}>
          Leafset
        </button>
        <span className="fill" />
        <button onClick={settings} aria-label="Settings">
          <SlidersHorizontal /> <span className="wide">Settings</span>
        </button>
      </header>
      <main className="shelf">
        <div className="row shelfTitle">
          <h1>Projects</h1>
          <span className="fill" />
          <button className="outline" onClick={() => start('Import')}>
            <ArrowUpFromLine />
            Import
          </button>
          <button className="primary" onClick={() => start('New project')}>
            <Plus />
            New<span className="wide"> project</span>
          </button>
        </div>
        {!projects.length ? (
          <div className="empty">
            <div className="paperPet" aria-hidden="true">
              <i />
              <b />
              <span />
            </div>
            <h2>Start your first project</h2>
            <p>Choose a template or drop a LaTeX project here.</p>
            <button className="primary" onClick={() => start('New project')}>
              Create project <ArrowRight />
            </button>
          </div>
        ) : (
          <>
            <div className="row shelfTools">
              <label className="row search">
                <Search />
                <input
                  aria-label="Find a project"
                  placeholder="Find a project"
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
                    className={grid === !!i ? 'active' : ''}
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
              <div className={grid ? 'gallery' : 'list'}>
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
                      <button className="openProject" onClick={() => open(p)}>
                        <div className="cover">
                          {cover ? (
                            <img alt="" src={cover} />
                          ) : (
                            <div className="sample">
                              <b>{p.name}</b>
                            </div>
                          )}
                        </div>
                        <div className="meta">
                          <strong>{p.name}</strong>
                          <small>
                            Created {date(p.created)} · {Object.keys(p.files).length}{' '}
                            {Object.keys(p.files).length === 1 ? 'file' : 'files'}
                          </small>
                        </div>
                        {!grid && <small className="wide">Edited {date(p.updated)}</small>}
                      </button>
                      <button
                        aria-label={'Options for ' + p.name}
                        className="more"
                        onClick={() => {
                          start('Project options')
                          pick(p)
                          rename(p.name)
                        }}
                      >
                        <MoreHorizontal />
                      </button>
                    </div>
                  )
                })}
                {!shown.length && <p>No matching projects.</p>}
              </div>
            </div>
          </>
        )}
        <p className="localNote">Saved in this browser. Export a ZIP to keep a backup.</p>
      </main>
      {dialog && (
        <Modal title={dialog} close={() => start('')}>
          {dialog === 'Import' && (
            <div className="choices">
              <p>Drop files here or choose a source.</p>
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
                Overleaf, Prism or Leafset ZIP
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
          {dialog === 'Project options' && selected && (
            <div className="choices">
              <p>{selected.name}</p>
              <button onClick={() => show('Rename project')}>
                <Pencil />
                Rename
              </button>
              <button onClick={() => update('duplicate')}>
                <Copy />
                Duplicate
              </button>
              <button onClick={() => zipProject(selected)}>
                <Download />
                Export source ZIP
              </button>
              <button className="danger" onClick={() => show('Delete project')}>
                <Trash2 />
                Delete
              </button>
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
              {dialog === 'New project' && (
                <div className="templateGrid">
                  {Object.keys(templates).map((t, i) => {
                    const Icon = icons[i]
                    return (
                      <button
                        key={t}
                        type="button"
                        className={t === template ? 'chosen' : ''}
                        onClick={() => choose(t)}
                      >
                        <Icon />
                        {t}
                      </button>
                    )
                  })}
                </div>
              )}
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
