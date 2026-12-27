import { Hanami } from './Hanami'
import { scope } from './libraryProfile'
import { android, hosted } from './hosted'
import { useProjectActions } from './ProjectActions'
import { actionLabel, type ViewAction } from './commands'
import type { PdfNavigation } from './Pdf'
import { useLocalAgent } from './LocalAgent'
import { Cable } from 'lucide-react'
import { useLive } from './LivePanel'
import { AccountButton, RailHandle } from './Navigation'
import { Collaboration } from './Collaboration'
import { useThreads } from './Threads'
import { Divider } from './Divider'
import { PageOrbit, PreviewArt } from './PreviewArt'
import { Actions } from './Actions'
import { useState, useEffect, useRef, useMemo, useLayoutEffect, lazy, Suspense } from 'react'
import {
  PanelLeft,
  LibraryBig,
  MessageSquare,
  Undo2,
  Redo2,
  ChevronDown,
  ListTree,
  ChevronLeft,
  Plus,
  ArrowUpFromLine,
  History,
  Settings2,
  Download,
  Play,
  Square,
  X,
  FileText,
  FileImage,
  FileCode,
  BookOpen,
  Pencil,
  Trash2,
  FileCheck2,
  ArrowDownToLine,
  Crosshair,
  AlertCircle,
  Check,
  Maximize2,
  Minimize2,
  Files,
  Search,
} from 'lucide-react'
import { undo, redo } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { Source, selectLine, lineAt, useSourceHistory, type Jump } from './Source'
import {
  assertProjectPaths,
  safePath,
  isTex,
  indexFiles,
  snapshot,
  textOf,
  type Project,
  type Engine,
} from './project'
import { diagnostic, type Position } from './compile'
import { isEditablePath, readImport } from './archive'
import { download } from './storage'
import { useProject } from './useProject'
import { useBuild } from './useBuild'
import { Modal, zipProject } from './Library'
import { Assistant } from './Assistant'
import { Brand } from './brand/Brand'
import type { Account } from './main'
const Pdf = lazy(() => import('./Pdf'))
const Literature = lazy(() => import('./Literature').then(({ Literature }) => ({ default: Literature })))
const isPdf = (path: string) => /\.pdf$/i.test(path)
function ImageFile({ data, name }: { data: Uint8Array; name: string }) {
  const url = useMemo(
    () =>
      URL.createObjectURL(
        new Blob([Uint8Array.from(data)], { type: 'image/' + name.split('.').at(-1) }),
      ),
    [data, name],
  )
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <div className="imagefile">
      <img src={url} alt={name} />
    </div>
  )
}
export default function Workspace({
  initial,
  back,
  account: session,
}: {
  initial: Project
  back: () => Promise<void>
  account: Account
}) {
  const { p, latest, change, flush, error } = useProject(initial)
  const account = { ...session, settings: () => session.projectSettings(latest.current) }
  const peerFiles = useRef<Project['files'] | null>(null)
  const live = useLive(p, latest, change, flush, (delta, why) => {
    if (delta.files) peerFiles.current = delta.files
    change(delta, why)
  })
  const [leaving, leave] = useState(false)
  const chat = useThreads()
  const engine = useBuild(p, latest, change)
  const pdfNav = useRef<PdfNavigation>(null)
  const [zoom, scale] = useState(1)
  const [collaboration, showCollaboration] = useState<'Collaborate' | 'Comments' | ''>('')
  const [active, setActive] = useState(p.main)
  const [tabs, openTabs] = useState([p.main])
  const [panel, switchPanel] = useState('Source')
  const [side, toggle] = useState(innerWidth > 1050)
  const drawer = side && innerWidth <= 1050
  const fileToggle = useRef<HTMLButtonElement>(null)
  const fileList = useRef<HTMLElement>(null)
  const [toolbar, mount] = useState<HTMLDivElement | null>(null)
  const [full, expand] = useState(false)
  const [dialog, show] = useState('')
  const [name, rename] = useState('')
  const [selected, pick] = useState<{ path: string; value: string | Uint8Array }>()
  const [warning, warn] = useState('')
  const [find, search] = useState('')
  const [selection, count] = useState(0)
  const [jump, focus] = useState<Jump>()
  const [point, position] = useState<Position>()
  const [ref, reference] = useState(() => (p.preview ? '' : Object.keys(p.files).find(isPdf) || ''))
  const view = useRef<EditorView>(null)
  const reviewMount = useRef<HTMLDivElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const cache = useSourceHistory(tabs, p.files)
  const idx = useMemo(() => indexFiles(p.files, p.main), [p.files, p.main])
  const problem = engine.problem
  const issue = diagnostic(problem)
  const pdfs = Object.keys(p.files).filter(isPdf)
  const bytes = ref ? p.files[ref] : engine.output?.pdf
  const paths = Object.keys(p.files)
  const title = typeof p.files[active] === 'string'
  const mobile = () => window.innerWidth <= 850
  function navigate(a: ViewAction) {
    const label = actionLabel(a)
    if (a.type === 'open_file') open(a.file, a.line)
    if (a.type === 'zoom') {
      const pct =
        a.value === 'fit'
          ? 100
          : typeof a.value === 'number'
            ? a.value
            : Math.min(300, Math.max(50, Math.round(zoom * 100) + (a.value === 'in' ? 15 : -15)))
      scale(pct / 100)
      if (bytes && mobile()) switchPanel('PDF')
      return bytes
        ? 'PDF zoom · ' + pct + '%'
        : 'Zoom set to ' + pct + '% for the next PDF. Choose Build to see it.'
    }
    if (a.type === 'page') {
      const nav = pdfNav.current
      if (!nav?.pages) throw Error('Open or build a PDF first.')
      if (nav.pages < a.value) throw Error('This PDF has ' + nav.pages + ' pages.')
      switchPanel('PDF')
      requestAnimationFrame(() => nav.go(a.value))
    }
    if (a.type === 'panel') {
      const v = a.value
      if (v === 'source') open(active)
      else if (v === 'chat') {
        expand(false)
        chat.expand(!mobile())
        switchPanel('Chat')
      } else if (v === 'pdf' || v === 'expand' || v === 'split') {
        switchPanel('PDF')
        expand(v === 'expand' && !mobile())
      } else if (v === 'files' || v === 'hide files') {
        if (v === 'files') expand(false)
        toggle(v === 'files')
      } else if (v === 'ai connections') account.connections(undefined, latest.current)
      else if (v === 'comments' || v === 'collaborate')
        showCollaboration(v === 'comments' ? 'Comments' : 'Collaborate')
      else
        show(
          {
            history: 'History',
            references: 'References',
            settings: 'Project settings',
            'build log': 'Build log',
            agent: 'Local agent',
          }[v],
        )
    }
    return label + ' · Done'
  }
  const controls = useProjectActions({
    latest,
    engine,
    change,
    flush,
    navigate,
    updated: (a) => {
      reference('')
      if (a.type === 'new_file') open(a.file)
      else if (a.type === 'rename_file' || a.type === 'remove_file') {
        openTabs((t) => t.filter((f) => f !== a.file))
        if (active === a.file) open(a.type === 'rename_file' ? a.name : latest.current.main)
      } else if (mobile() && (a.type === 'build' || a.type === 'export_pdf')) switchPanel('PDF')
    },
    state: () => ({
      project: p.name,
      main: p.main,
      compiler: p.engine,
      active,
      files: paths.slice(0, 80),
      fileCount: paths.length,
      outline: idx.outline.slice(0, 26).map((s) => [s.name.slice(0, 90), s.file, s.line]),
      missingCitations: idx.missing.filter((key) => key.length <= 160).slice(0, 16),
      comments: Object.values(p.comments ?? {}).flat().length,
      shared: !!p.shared,
      connectedEditors: live.room.online.length,
      syncPending: live.room.waiting,
      autoBuild: engine.auto,
      building: engine.busy,
      issue: problem ? issue.issue.slice(0, 240) : undefined,
      pdf: {
        file: ref || 'Output',
        visible: !!bytes,
        current: ref ? undefined : engine.fresh,
        zoom: Math.round(zoom * 100),
        page: pdfNav.current?.page,
        pages: pdfNav.current?.pages,
      },
    }),
  })
  const agent = useLocalAgent(
    latest,
    engine.validate,
    (next, out) => {
      change(snapshot(next), 'Before agent edit')
      engine.accept(next, out)
      reference('')
    },
    controls,
  )
  useEffect(() => {
    const desktop = matchMedia('(min-width: 1051px)')
    const phone = matchMedia('(max-width: 850px)')
    const resize = () => {
      toggle(desktop.matches)
      expand(false)
      if (phone.matches) chat.expand(false)
    }
    desktop.addEventListener('change', resize)
    phone.addEventListener('change', resize)
    return () => {
      desktop.removeEventListener('change', resize)
      phone.removeEventListener('change', resize)
    }
  }, [])
  useLayoutEffect(() => {
    if (!p.shared) return
    if (!Object.hasOwn(p.files, active)) setActive(p.main)
    openTabs((t) => {
      const keep = t.filter((f) => Object.hasOwn(p.files, f))
      if (!keep.length) return [p.main]
      return keep.length === t.length ? t : keep
    })
    if (ref && !Object.hasOwn(p.files, ref)) reference('')
  }, [p.files])
  function open(file: string, line?: number) {
    chat.expand(false)
    if (isPdf(file)) {
      reference(file)
      switchPanel('PDF')
    } else {
      setActive(file)
      if (file !== active) {
        count(0)
        engine.preview(undefined)
      }
      openTabs((t) => (t.includes(file) ? t : [...t, file]))
      if (line) focus({ file, line })
      switchPanel('Source')
      expand(false)
    }
    if (innerWidth <= 1050) toggle(false)
  }
  useLayoutEffect(() => {
    document
      .querySelector('.openTabs .selected')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])
  useEffect(() => {
    if (jump && view.current && jump.file === active) {
      selectLine(view.current, jump.line)
      focus(undefined)
    }
  }, [jump, active])
  useLayoutEffect(() => {
    if (drawer) fileList.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [drawer])
  function closeDrawer() {
    toggle(false)
    fileToggle.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.isComposing || e.keyCode === 229 || document.querySelector('dialog[open]')) return
      if (drawer && e.key === 'Escape' && !document.querySelector(':popover-open')) closeDrawer()
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (drawer) toggle(false)
        expand(false)
        if (mobile()) switchPanel('Chat')
        requestAnimationFrame(() =>
          document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(),
        )
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        build()
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        change({}, 'Saved checkpoint')
        void flush()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  function build(save = false) {
    reference('')
    if (mobile()) switchPanel('PDF')
    void engine.build(save)
  }
  function add() {
    upload.current?.click()
  }
  function exportSource() {
    try {
      zipProject(latest.current)
    } catch (error) {
      warn((error as Error).message)
    }
  }
  async function attach(list: File[]) {
    if (!list.length) return
    try {
      const files = await readImport(list)
      const existing = Object.keys(latest.current.files)
      assertProjectPaths([...existing, ...Object.keys(files)])
      change({ files: { ...latest.current.files, ...files } }, 'Before import')
      const pdf = Object.keys(files).find(isPdf)
      if (pdf) open(pdf)
      else toggle(true)
    } catch (e) {
      warn((e as Error).message)
    }
  }
  function createFile() {
    try {
      const current = latest.current
      const path = safePath(name.trim())
      const before = selected?.path
      if (path === before) return show('')
      if (selected && current.files[selected.path] !== selected.value)
        throw Error('This file changed. Cancel and open it again before renaming.')
      assertProjectPaths([...Object.keys(current.files).filter((f) => f !== before), path])
      if (!isEditablePath(path))
        throw Error('Use a supported text file extension such as .tex, .bib or .sty.')
      if (before === current.main && !isTex(path))
        throw Error('The main document needs a .tex extension.')
      const files = { ...current.files, [path]: selected?.value ?? '' }
      const comments = { ...current.comments }
      if (before) {
        if (comments[before]) comments[path] = comments[before]
        delete comments[before]
        delete files[before]
        openTabs((prev) => prev.filter((f) => f !== before))
      }
      change(
        { files, comments, main: before === current.main ? path : current.main },
        selected ? 'Before renaming' : 'Before adding file',
      )
      show('')
      open(path)
    } catch (e) {
      warn((e as Error).message)
    }
  }
  function remove() {
    if (!selected) return
    const current = latest.current
    const { path, value } = selected
    show('')
    if (current.main === path || current.files[path] !== value)
      return warn('This file changed. Review it again before removing it.')
    const files = { ...current.files }
    delete files[path]
    const comments = { ...current.comments }
    delete comments[path]
    change({ files, comments }, 'Before removal')
    openTabs((t) => t.filter((f) => f !== path))
    if (ref === path) reference('')
    if (active === path) open(current.main)
  }
  function locate() {
    if (!view.current || !engine.output || !engine.fresh) return
    const n = lineAt(view.current)
    const target = engine.output.map
      .filter((pt) => pt.file === active)
      .sort((a, b) => Math.abs(a.line - n) - Math.abs(b.line - n))[0]
    if (target) {
      position({ ...target })
      reference('')
      switchPanel('PDF')
    } else warn('This line has no position in the built PDF.')
  }
  function insert(s: string) {
    const v = view.current
    if (v) {
      v.dispatch(v.state.replaceSelection(s))
      v.focus()
      switchPanel('Source')
    }
    show('')
  }
  const out = engine.output
  const editPreview = ref ? undefined : engine.candidate
  const filesButton = (
    <button
      ref={fileToggle}
      aria-label="Toggle files"
      title="Files"
      aria-pressed={side && !full}
      onClick={() => {
        toggle(full || !side)
        expand(false)
      }}
    >
      <PanelLeft />
    </button>
  )
  const attachButton = (
    <button onClick={add} title="Add files" aria-label="Add files">
      <ArrowUpFromLine />
    </button>
  )
  return (
    <div className={'studio screen ' + (side ? 'side ' : '') + (full ? 'full ' : '') + 'show' + panel}>
      <header>
        <button
          onClick={async () => {
            leave(true)
            if (await live.finish()) await back()
          }}
          disabled={live.ending}
          aria-label="Back to projects"
          title="Projects"
        >
          <ChevronLeft />
          <span className="wide">
            <Brand />
            <Hanami place="mark" />
          </span>
        </button>
        {!full && filesButton}
        <button
          className="projectName"
          title={p.name + ' · Rename project'}
          onClick={() => {
            rename(p.name)
            show('Rename project')
          }}
        >
          {p.name}
        </button>
        <span className="fill" />

        <Collaboration
          dialog={collaboration}
          show={showCollaboration}
          live={live}
          project={p}
          active={active}
          view={view}
          open={open}
          change={change}
        />
        <button aria-label="History" title="History" onClick={() => show('History')}>
          <History />
        </button>
        <button
          aria-label="Project settings"
          title="Settings and export"
          onClick={() => show('Project settings')}
        >
          <Settings2 />
        </button>
      </header>
      {agent.review}
      {controls.review}
      {live.notice && (
        <Modal
          title="Sync pending"
          close={() => {
            live.warn('')
            leave(false)
          }}
        >
          <p>{live.notice}</p>
          <button
            className="outline"
            onClick={() => {
              live.warn('')
              leave(false)
            }}
          >
            Stay here
          </button>
          <button
            onClick={async () => {
              if ((await live.finish(true)) && leaving) await back()
            }}
          >
            Continue with local copy
          </button>
        </Modal>
      )}
      {error && (
        <div className="unsaved">
          {error}
          <button onClick={exportSource}>Save ZIP</button>
        </div>
      )}
      <nav className="phoneNav">
        {['Source', 'PDF', 'Chat'].map((v) => (
          <button
            key={v}
            aria-pressed={panel === v}
            className={panel === v ? 'active' : ''}
            onClick={() => {
              chat.expand(false)
              switchPanel(v)
              toggle(false)
              expand(false)
            }}
          >
            {v}
          </button>
        ))}
      </nav>
      <main className="panes">
        {side && (
          <>
            <button className="scrim" aria-label="Close files" onClick={closeDrawer} />
            <aside
              ref={fileList}
              aria-label="Project files"
              onKeyDown={(e) => {
                if (!drawer && e.key === 'Escape' && !e.currentTarget.querySelector(':popover-open'))
                  closeDrawer()
              }}
            >
              <div className="fileSections">
                <div className="row">
                  <strong>Project files</strong>
                  <span className="fill" />
                  {attachButton}
                  <button
                    aria-label="New file"
                    title="New file"
                    onClick={() => {
                      rename('')
                      pick(undefined)
                      show('New file')
                    }}
                  >
                    <Plus />
                  </button>
                </div>
                {paths.map((f) => (
                  <div key={f} className={'row file ' + (f === active ? 'active' : '')}>
                    <button className="fill" title={f} onClick={() => open(f)}>
                      {isTex(f) ? (
                        <FileCode />
                      ) : typeof p.files[f] === 'string' || isPdf(f) ? (
                        <FileText />
                      ) : (
                        <FileImage />
                      )}
                      <span>{f}</span>
                    </button>
                    <Actions
                      label={'Manage ' + f}
                      items={[
                        typeof p.files[f] === 'string' && {
                          name: 'Rename file',
                          icon: <Pencil />,
                          run: () => {
                            pick({ path: f, value: p.files[f] })
                            rename(f)
                            show('Rename file')
                          },
                        },
                        isTex(f) &&
                          f !== p.main && {
                            name: 'Use as main document',
                            icon: <FileCheck2 />,
                            run: () => change({ main: f }, 'Changed main file'),
                          },
                        {
                          name: 'Download file',
                          icon: <ArrowDownToLine />,
                          run: () => {
                            const value = p.files[f]
                            download(
                              f,
                              typeof value === 'string' ? new TextEncoder().encode(value) : value,
                              'application/octet-stream',
                            )
                          },
                        },
                        f !== p.main && {
                          name: 'Remove file',
                          danger: true,
                          icon: <Trash2 />,
                          run: () => {
                            pick({ path: f, value: p.files[f] })
                            show('Remove file')
                          },
                        },
                      ]}
                    />
                  </div>
                ))}
                <hr />
                <button className="citeLink" onClick={() => show('References')}>
                  <BookOpen />
                  References <small>{idx.cites.length}</small>
                  {!!(idx.missing.length + idx.duplicates.length) && <AlertCircle />}
                </button>
                <button className="citeLink" onClick={() => show('Find literature')}>
                  <LibraryBig />
                  Find literature
                </button>
                <hr />
                <details className="outlineTree" open>
                  <summary>
                    <ListTree />
                    Outline
                    <ChevronDown />
                  </summary>
                  {!idx.outline.length && <small>Sections appear here as you write.</small>}
                  {idx.outline.map(({ file, name, line, level }, i) => (
                    <button
                      key={i}
                      className="outlineItem"
                      style={{ paddingLeft: 7 + 13 * level }}
                      title={file}
                      onClick={() => open(file, line)}
                    >
                      <span>{String(i + 1).padStart(2, '0')}</span>
                      <span>{name}</span>
                    </button>
                  ))}
                </details>
              </div>
              <Hanami place="rail" />
              <AccountButton account={account} />
            </aside>
            <RailHandle />
          </>
        )}
        <section
          inert={drawer}
          aria-hidden={drawer || undefined}
          className={'editing' + (chat.wide ? ' conversation' : '')}
          aria-label="Source editor"
        >
          <div className="tabs row">
            <div className="openTabs row">
              <div className={'tab wide' + (chat.wide ? ' selected' : '')}>
                <button
                  aria-pressed={chat.wide}
                  aria-label="Toggle conversation"
                  title="Conversation"
                  onClick={() => chat.expand(!chat.wide)}
                >
                  <MessageSquare />
                  Chat
                </button>
              </div>
              {tabs
                .filter((t) => Object.hasOwn(p.files, t))
                .map((t) => (
                  <div key={t} className={'row tab ' + (active === t && !chat.wide ? 'selected' : '')}>
                    <button title={t} aria-pressed={active === t && !chat.wide} onClick={() => open(t)}>
                      <FileCode />
                      <span>{t}</span>
                    </button>
                    {tabs.length > 1 && (
                      <button
                        aria-label={'Close ' + t}
                        onClick={() => {
                          const rest = tabs.filter((f) => f !== t)
                          openTabs(rest)
                          if (t === active) open(rest.at(-1)!)
                        }}
                      >
                        <X />
                      </button>
                    )}
                  </div>
                ))}
            </div>
            <button
              aria-label="Undo"
              title="Undo"
              disabled={!title || chat.wide}
              onClick={() => view.current && undo(view.current)}
            >
              <Undo2 />
            </button>
            <button
              aria-label="Redo"
              title="Redo"
              disabled={!title || chat.wide}
              onClick={() => view.current && redo(view.current)}
            >
              <Redo2 />
            </button>
            {selection > 0 && (
              <button
                onClick={() => {
                  switchPanel('Chat')
                  requestAnimationFrame(() =>
                    document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(),
                  )
                }}
              >
                Edit selection
              </button>
            )}
            <button
              aria-label="Find in PDF"
              title="Find line in PDF"
              disabled={!engine.fresh || !!engine.candidate}
              onClick={locate}
            >
              <Crosshair />
            </button>
          </div>
          <div className="reviewMount" ref={reviewMount} />
          {title ? (
            <Source
              key={active}
              file={active}
              history={cache}
              view={view}
              remote={peerFiles.current === p.files}
              text={textOf(p.files, active)}
              citations={idx.cites}
              onSelect={count}
              onEdit={(value) => {
                if (value !== latest.current.files[active])
                  change({ files: { ...latest.current.files, [active]: value } })
              }}
            />
          ) : /\.(png|jpe?g|gif|webp)$/i.test(active) ? (
            <ImageFile name={active} data={p.files[active] as Uint8Array} />
          ) : (
            <div className="center">Binary file · {active}</div>
          )}
          <Assistant
            reviewMount={reviewMount}
            controls={controls}
            key={'chat:' + active}
            chat={chat}
            chatting={mobile() ? panel === 'Chat' : chat.wide}
            editSource={() => {
              chat.expand(false)
              switchPanel('Source')
            }}
            pdf={bytes instanceof Uint8Array ? bytes : undefined}
            referencePdf={!!ref}
            pdfName={ref || p.main.replace(/\.tex$/i, '.pdf')}
            insert={(s) => {
              chat.expand(false)
              insert(s)
            }}
            p={p}
            current={() => latest.current}
            file={active}
            account={account}
            view={view}
            selection={selection}
            attach={add}
            validate={engine.validate}
            previewing={!!editPreview}
            preview={(out) => {
              if (out) reference('')
              engine.preview(out)
            }}
            accept={(next, out) => {
              change(snapshot(next), 'Before AI edit')
              engine.accept(next, out)
              reference('')
            }}
            busy={engine.busy}
          />
        </section>
        {!drawer && <Divider />}
        <section
          inert={drawer}
          aria-hidden={drawer || undefined}
          className="preview"
          aria-label="PDF preview"
        >
          <div className="row tools">
            {full && filesButton}
            <button
              className="build"
              title="Build (Ctrl + Enter)"
              onClick={() => (engine.busy ? engine.stop() : build())}
            >
              {engine.busy ? (
                <>
                  <Square />
                  Stop
                </>
              ) : (
                <>
                  <Play />
                  Build
                </>
              )}
            </button>
            <button
              title="Build automatically after editing"
              role="switch"
              aria-checked={engine.auto}
              onClick={() => engine.automatic(!engine.auto)}
            >
              Auto
              <i />
            </button>
            <span className="fill" />
            <div className="pagination" ref={mount} />
            {pdfs.length > 0 && (
              <select aria-label="Preview file" value={ref} onChange={(e) => reference(e.target.value)}>
                <option value="">Output</option>
                {pdfs.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            )}
            {!ref && out && (
              <button className="result" title="Build log" onClick={() => show('Build log')}>
                {engine.candidate ? (
                  'Preview of edit'
                ) : !engine.fresh ? (
                  'Out of date'
                ) : (
                  <>
                    <Check />
                    {(out.ms / 1000).toFixed(1)} s
                  </>
                )}
              </button>
            )}
            <button
              className="wide"
              aria-label={full ? 'Restore split view' : 'Expand preview'}
              title={full ? 'Restore split view' : 'Expand preview'}
              onClick={() => expand(!full)}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button
              className="export"
              title={editPreview ? 'Export preview PDF without applying edits' : 'Export PDF'}
              disabled={engine.busy}
              onClick={() =>
                editPreview
                  ? download(p.name + ' - preview.pdf', editPreview.pdf, 'application/pdf')
                  : build(true)
              }
              aria-label="Export PDF"
            >
              <Download />
            </button>
          </div>
          {problem && !ref && (
            <div className="problem" role="alert">
              <AlertCircle />
              <div className="fill">
                {issue.issue}{' '}
                {issue.line > 0 && (
                  <button
                    onClick={() =>
                      open(issue.file && paths.includes(issue.file) ? issue.file : p.main, issue.line)
                    }
                  >
                    Line {issue.line}
                  </button>
                )}
                <button onClick={() => show('Build log')}>View log</button>
              </div>
            </div>
          )}
          {bytes instanceof Uint8Array ? (
            <Suspense fallback={<div className="center">Opening PDF…</div>}>
              <Pdf
                key={ref}
                navigation={pdfNav}
                zoom={zoom}
                scale={scale}
                toolbar={toolbar}
                bytes={bytes}
                map={ref || !engine.fresh ? [] : out?.map || []}
                jump={point}
                locate={(pt) => open(pt.file, pt.line)}
                stats={
                  ref || engine.candidate
                    ? undefined
                    : (_, img) => {
                        try {
                          localStorage.setItem('cover:' + p.id + scope, img)
                        } catch {
                          /* Preview storage is optional. */
                        }
                      }
                }
              />
            </Suspense>
          ) : (
            <div className="center emptyPreview">
              <PreviewArt busy={engine.busy} />
              <h2 role="status">{engine.busy ? 'Building your PDF…' : 'Preview your document'}</h2>
              {hosted && !android && <small>The first build downloads up to 240 MB.</small>}
              <button className="primary" onClick={() => (engine.busy ? engine.stop() : build())}>
                {engine.busy ? (
                  <>
                    <Square />
                    Stop build
                  </>
                ) : (
                  <>
                    <Play />
                    Build PDF
                  </>
                )}
              </button>
              <small>
                {p.engine}
                <span className="wide">
                  {' '}
                  · <kbd>Ctrl</kbd> + <kbd>Enter</kbd>
                </span>
              </small>
            </div>
          )}
          {engine.busy && bytes && (
            <div className="buildIndicator" role="status">
              <PageOrbit />
              Building…
            </div>
          )}
        </section>
      </main>
      <input
        ref={upload}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          void attach([...(e.target.files || [])])
          e.target.value = ''
        }}
      />
      {dialog && (
        <Modal title={dialog} close={() => show('')}>
          {dialog === 'Local agent' && agent.controls}
          {dialog === 'Project settings' && (
            <>
              <label>
                Main file
                <select
                  value={p.main}
                  onChange={(e) => {
                    change({ main: e.target.value }, 'Changed main file')
                    reference('')
                  }}
                >
                  {paths.filter(isTex).map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label>
                Compiler
                <select
                  aria-label="Compiler"
                  value={p.engine}
                  onChange={(e) => change({ engine: e.target.value as Engine }, 'Compiler changed')}
                >
                  {['pdfLaTeX', 'XeLaTeX', 'LuaLaTeX'].map((e) => (
                    <option key={e}>{e}</option>
                  ))}
                </select>
              </label>
              <div className="choices">
                <button onClick={exportSource}>
                  <Download />
                  Export source ZIP
                </button>
                <button
                  onClick={() => {
                    show('')
                    account.settings()
                  }}
                >
                  <Settings2 />
                  Editor and AI settings
                </button>
                <button onClick={() => show('Local agent')}>
                  <Cable />
                  Local agent · MCP{agent.enabled ? ' · On' : ''}
                </button>
                <button onClick={() => show('Build log')}>
                  <Files />
                  Build log
                </button>
              </div>
            </>
          )}
          {dialog === 'Build log' && (
            <pre>{problem || out?.log || 'Build the project to see diagnostics.'}</pre>
          )}
          {dialog === 'History' && (
            <div className="choices">
              <p>
                Restore files, compiler settings and saved comments. The current version will also be
                saved.
              </p>
              <button
                onClick={() => {
                  change({}, 'Saved checkpoint')
                  void flush()
                }}
              >
                <Plus />
                Save checkpoint
              </button>
              {p.history.map((h, i) => (
                <button
                  key={i}
                  onClick={() => {
                    // Older snapshots only stored sources. Keep their surviving files' current notes.
                    const comments =
                      h.comments ??
                      Object.fromEntries(
                        Object.entries(latest.current.comments ?? {}).filter(([path]) =>
                          Object.hasOwn(h.files, path),
                        ),
                      )
                    change({ ...snapshot(h), comments }, 'Before restore')
                    openTabs([h.main])
                    reference('')
                    open(h.main)
                    show('')
                  }}
                >
                  <History />
                  {h.why}
                  <small>{new Date(h.date).toLocaleString()}</small>
                </button>
              ))}
            </div>
          )}
          {dialog === 'Find literature' && (
            <Suspense fallback={<small role="status">Opening literature search…</small>}>
              <Literature
                files={p.files}
                seed={
                  view.current?.state.sliceDoc(
                    view.current.state.selection.main.from,
                    view.current.state.selection.main.to,
                  ) || find
                }
                save={(path, bib) => {
                  const files = latest.current.files
                  if (!Object.hasOwn(files, path)) assertProjectPaths([...Object.keys(files), path])
                  else if (typeof files[path] !== 'string')
                    throw Error('Choose an editable bibliography file.')
                  change(
                    { files: { ...files, [path]: textOf(files, path).trimEnd() + '\n\n' + bib + '\n' } },
                    'Before adding reference',
                  )
                }}
              />
            </Suspense>
          )}
          {dialog === 'References' && (
            <>
              <div className="row referenceSearch">
                <label className="search row fill">
                  <Search />
                  <input
                    value={find}
                    onChange={(e) => search(e.target.value)}
                    aria-label="Find citation"
                    placeholder="Filter by key or title"
                  />
                </label>
                <button className="outline" onClick={() => show('Find literature')}>
                  <LibraryBig />
                  Find literature
                </button>
              </div>
              {idx.missing.length > 0 && (
                <p className="danger">Missing keys · {idx.missing.join(', ')}</p>
              )}
              {idx.duplicates.length > 0 && (
                <p className="danger">Duplicate keys · {idx.duplicates.join(', ')}</p>
              )}
              {!idx.cites.length && (
                <p>Add a .bib file or a bibliography with bibitem entries to insert references here.</p>
              )}
              {idx.cites.length > 0 &&
                !idx.cites.some((c) =>
                  (c.key + ' ' + c.title).toLowerCase().includes(find.toLowerCase()),
                ) && <p>No matching references.</p>}
              <div className="choices">
                {idx.cites
                  .filter((c) => (c.key + ' ' + c.title).toLowerCase().includes(find.toLowerCase()))
                  .map((c, i) => (
                    <button key={i} disabled={!title} onClick={() => insert('\\cite{' + c.key + '}')}>
                      <Plus />
                      {c.key} <small>{c.title || c.source}</small>
                    </button>
                  ))}
              </div>
            </>
          )}
          {dialog === 'Remove file' && (
            <>
              <p>Remove {selected?.path} from this project?</p>
              <button onClick={remove} className="danger">
                Remove
              </button>
            </>
          )}
          {['New file', 'Rename file', 'Rename project'].includes(dialog) && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (dialog === 'Rename project') {
                  change({ name: name.trim() })
                  show('')
                } else createFile()
              }}
            >
              <input
                autoFocus
                onFocus={(e) => e.target.select()}
                aria-label="Name"
                maxLength={150}
                value={name}
                onChange={(e) => rename(e.target.value)}
                placeholder={dialog === 'Rename project' ? 'Project name' : 'section.tex'}
              />
              {dialog === 'Rename file' && (
                <p>Update any references to this path in the source after renaming.</p>
              )}
              <div className="formActions">
                <button type="button" onClick={() => show('')}>
                  Cancel
                </button>
                <button className="primary submit" disabled={!name.trim()}>
                  <Check />
                  {dialog === 'New file' ? 'Create file' : 'Save'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
      {warning && (
        <Modal title="Check the file" close={() => warn('')}>
          <p>{warning}</p>
        </Modal>
      )}
    </div>
  )
}
