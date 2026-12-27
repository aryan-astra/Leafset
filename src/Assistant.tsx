import { localCommand } from './commands'
import type { ProjectActions } from './ProjectActions'
import {
  Command,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  FolderOpen,
  Files,
  Layers,
  Link2,
  Plug,
  HardDriveDownload,
  MessageSquare,
  Mic,
  ScanText,
} from 'lucide-react'
import { AlignLeft, Radical, Feather, Eye, MessagesSquare } from 'lucide-react'
import {
  classify,
  requestsEdit,
  connectionLabel,
  linkModelName,
  writingRequest,
  onDevice,
  packagePrompt,
  type Route,
  type App,
} from './routing'
import { refreshConnectionStatus } from './Connections'
import { ModelPicker } from './ModelPicker'
import { Handoff } from './RouteSettings'
import { createPortal } from 'react-dom'
import { present, type Decision } from './inline'
import { ThreadBar, type Threads } from './Threads'
import { demo } from './mode'
import { lazy, Suspense, useState, useRef, useEffect } from 'react'
import { ArrowUp, Square, Check, X } from 'lucide-react'
import {
  passages,
  apply,
  api,
  caution,
  checkReferences,
  checkProse,
  parseAnswer,
  parseReview,
  contextFor,
  type Review,
} from './changes'
import { type Project, textOf } from './project'
import type { Account } from './main'
import { Modal } from './Library'
import type { EditorView } from '@codemirror/view'
import { diagnostic, type Output } from './compile'

const TokenUsage = lazy(() => import('./TokenUsage'))
const InputTools = lazy(() => import('./InputTools'))
const VoiceTools = lazy(() => import('./VoiceTools'))

function ComposerTool({
  voice = false,
  disabled,
  children,
}: {
  voice?: boolean
  disabled: boolean
  children: (close: () => void) => React.ReactNode
}) {
  const [open, show] = useState(false)
  const close = () => show(false)
  const name = voice ? 'Voice & language' : 'Whiteboard to LaTeX'
  return (
    <>
      <button
        aria-label={voice ? 'Dictate a message' : name}
        title={voice ? 'Dictate, read aloud or translate' : 'Images, PDF pages and whiteboard to LaTeX'}
        disabled={disabled}
        onClick={() => show(true)}
      >
        {voice ? <Mic /> : <ScanText />}
      </button>
      {open &&
        createPortal(
          <Modal title={name} close={close}>
            <Suspense fallback={<small role="status">Loading…</small>}>{children(close)}</Suspense>
          </Modal>,
          document.body,
        )}
    </>
  )
}

type Request = {
  // A resize can switch between Chat and Source while the preview is open.
  mode: string
  credential?: string
  effort?: string
  workspace?: boolean
  route: Route
  image?: boolean
  proseOnly?: boolean
  readOnly?: boolean
  partial?: boolean
  model: string
  display: string
  source: string
  from: number
  to: number
  file: string
  request: string
  target: string
  context: Partial<ReturnType<typeof contextFor>> & {
    workspace?: Record<string, unknown>
    conversation: Threads['recent']
  }
  base: Project
}
type Proposal = Review & { job: Request }
type Props = {
  reviewMount: React.RefObject<HTMLDivElement | null>
  controls: ProjectActions
  editSource: () => void
  pdf?: Uint8Array
  referencePdf: boolean
  pdfName: string
  chatting: boolean
  insert: (s: string) => void
  chat: Threads
  p: Project
  account: Account
  file: string
  view: React.RefObject<EditorView | null>
  selection: number
  attach: () => void
  validate: (p: Project, signal: AbortSignal) => Promise<Output>
  accept: (p: Project, o: Output) => void
  preview: (o?: Output) => void
  previewing: boolean
  current: () => Project
  busy: boolean
}
export function Assistant({
  reviewMount,
  controls,
  editSource,
  pdf,
  referencePdf,
  pdfName,
  chatting,
  chat,
  insert,
  p,
  file,
  view,
  account,
  selection,
  attach,
  validate,
  accept,
  preview,
  previewing,
  current,
  busy,
}: Props) {
  const [guide, showGuide] = useState(false)
  const [scope, setScope] = useState('Document')
  const [reading, preparing] = useState(false)
  const pending = chat.current.pending
  const [sourceModeChoice, choose] = useState('Assisted')
  const mode = chatting ? 'Assisted' : sourceModeChoice
  const {
    ask,
    current: { draft: question },
  } = chat
  const task = classify(question, chatting),
    route = account.rules[task]
  const editing =
    !chatting ||
    scope === 'Edit' ||
    ((scope === 'Source' || (scope === 'Document' && !referencePdf)) && requestsEdit(question))
  const pdfMode = !editing && !!pdf && scope === 'Document'
  const projectMode = chatting && scope === 'Project'
  const sourceMode = editing || projectMode || scope === 'Source' || (scope === 'Document' && !pdf)
  const link = account.links.find((l) => route === 'Key:' + l.provider)
  const keyed = route.startsWith('Key:')
  const command = localCommand(question)
  const workspace = !editing && scope !== 'General'
  const effort = link?.effort ?? (route === 'Connected' ? account.effort : undefined)
  const [note, reply] = useState('')
  const [proposal, review] = useState<Proposal>()
  const [job, confirm] = useState<Request>()
  const [working, status] = useState('')
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [cursor, jump] = useState(0)
  const scroll = useRef<number | undefined>(undefined)
  const all = proposal?.edits.map((_, i) => i) ?? []
  const included = (choices: Decision[]) =>
    all.filter(
      (i) => choices[i] === 'keep' || (choices[i] === undefined && sourceModeChoice !== 'Manual'),
    )
  const checked = included(decisions)
  const remaining = all.filter((i) => decisions[i] !== 'undo')
  const locked = busy || !!working
  const abort = useRef<AbortController | null>(null)
  const cache = useRef<{ text: string; out: Output } | null>(null)
  const prompt = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!proposal || !view.current) return
    const editor = view.current
    present(editor, proposal.job, proposal.edits, { decisions, decide, locked, cursor }, scroll.current)
    scroll.current = undefined
  }, [proposal, decisions, locked, cursor, view])
  useEffect(() => {
    if (!proposal || !view.current) return
    const editor = view.current
    return () => {
      if (editor.dom.isConnected) present(editor, proposal.job, [])
    }
  }, [proposal, view])
  function clear() {
    reply('')
    review(undefined)
    preview(undefined)
    cache.current = null
  }
  useEffect(
    () => () => {
      abort.current?.abort()
    },
    [],
  )
  useEffect(() => {
    if (
      proposal &&
      (p.files !== proposal.job.base.files ||
        p.main !== proposal.job.base.main ||
        p.engine !== proposal.job.base.engine)
    ) {
      clear()
      reply('The source changed. Ask again using the current version.')
    }
  }, [p.files, p.main, p.engine, proposal])
  const direct = route === 'Connected' || route === 'Browser' || keyed
  const canPreview = direct && !command && task !== 'Illustration' && !question.trim().startsWith('/')
  async function start(previewOnly = false) {
    if (reading || pending || working || proposal || !question.trim()) return
    if (previewOnly && !canPreview) return
    const dispatch = (request: Request) => {
      if (previewOnly || !direct) confirm(request)
      else send(request)
    }
    if (command) {
      reply('')
      chat.askQuestion('Workspace', question, async (signal) =>
        controls.request(command, 'local', current(), signal),
      )
      return
    }
    if (/^\/(?:help|commands)?$/i.test(question.trim())) {
      ask('')
      showGuide(true)
      return
    }
    if (task === 'Illustration') {
      confirm({
        mode,
        image: true,
        route,
        model: '',
        display: route,
        source: '',
        file: '',
        from: 0,
        to: 0,
        target: '',
        context: { conversation: [] },
        base: p,
        readOnly: true,
        request: question,
      })
      return
    }
    if (keyed && (!link?.model || connectionLabel(link) !== 'Connected')) {
      account.connections(route.slice(4), p)
      return
    }
    if (route === 'Connected' && !account.session.sharing) {
      account.connect()
      return
    }
    if (route === 'Connected' && !account.model) {
      account.settings()
      return
    }
    if (chatting && !sourceMode) {
      reply('')
      preparing(true)
      const controller = new AbortController()
      abort.current = controller
      try {
        const result = pdfMode
          ? await (await import('./Pdf')).readPdf(pdf!)
          : { text: '', partial: false }
        if (controller.signal.aborted) return
        dispatch({
          mode,
          route,
          credential: link?.credential,
          effort,
          workspace,
          model: link?.model ?? account.model?.slug ?? '',
          display: link
            ? link.provider + ' · ' + linkModelName(link)
            : route === 'Connected'
              ? account.model!.displayName
              : route === 'Browser'
                ? 'On this device'
                : route,
          base: p,
          readOnly: true,
          partial: result.partial || result.text.length > 12000,
          source: '',
          file: pdfMode ? pdfName : 'General',
          from: 0,
          to: 0,
          target: passages(result.text, question),
          request: question,
          context: { conversation: chat.recent, workspace: workspace ? controls.state() : undefined },
        })
      } catch (e) {
        reply((e as Error).message)
      } finally {
        if (abort.current === controller) abort.current = null
        preparing(false)
      }
      return
    }
    const targetFile = projectMode ? p.main : file
    const src = textOf(p.files, targetFile)
    const selection = projectMode ? undefined : view.current?.state.selection.main
    // CodeMirror counts one character per line break, even in Windows source files.
    const offset = (position: number) => {
      if (!src.includes('\r\n')) return position
      let end = position
      for (let n = 0; n < end && n < src.length; n++) if (src[n] === '\r' && src[n + 1] === '\n') end++
      return end
    }
    const from = selection && !selection.empty ? offset(selection.from) : 0,
      to = selection && !selection.empty ? offset(selection.to) : src.length
    const original = src.slice(from, to)
    const target = editing ? original : passages(original, question)
    if (editing && (typeof p.files[targetFile] !== 'string' || (target.length && !target.trim()))) {
      reply('Open a text file and select a passage, or clear the selection to edit the file.')
      return
    }
    if (target.length > 50000 || question.length > 15000) {
      reply('Select a shorter section or shorten your request.')
      return
    }
    const context: Request['context'] = {
      ...contextFor(p.files, targetFile, question, target, from),
      conversation: chat.recent,
    }
    if (workspace) {
      context.workspace = controls.state()
      delete context.outline
    }
    dispatch({
      mode,
      readOnly: !editing,
      proseOnly: editing && writingRequest(question) !== question,
      partial: target !== original,
      route,
      credential: link?.credential,
      effort,
      workspace,
      model: link?.model ?? account.model?.slug ?? '',
      display: link
        ? link.provider + ' · ' + linkModelName(link)
        : route === 'Connected'
          ? account.model!.displayName
          : route === 'Browser'
            ? 'On this device'
            : route,
      base: p,
      source: src,
      file: targetFile,
      from,
      to,
      target,
      request: editing ? writingRequest(question) : question,
      context,
    })
    reply('')
  }
  function ensure(j: Request, signal: AbortSignal) {
    signal.throwIfAborted()
    if (
      j.base.files !== current().files ||
      j.base.main !== current().main ||
      j.base.engine !== current().engine
    )
      throw Error('The document changed during review. No edits applied.')
  }
  function revisedSource(group: Proposal, ids: number[]) {
    const j = group.job
    const selected = group.edits.filter((_, i) => ids.includes(i))
    return j.source.slice(0, j.from) + apply(j.target, selected) + j.source.slice(j.to)
  }
  function goTo(index: number) {
    scroll.current = (index + all.length) % all.length
    jump(scroll.current)
  }
  function decide(index: number, choice: Decision) {
    if (!proposal || locked) return
    const next = [...decisions]
    next[index] = choice
    setDecisions(next)
    jump(index)
    const ids = included(next)
    // A previously rendered selection must never survive a failed partial commit.
    const saved = cache.current
    const exact = saved && ids.length && saved.text === revisedSource(proposal, ids)
    if (!exact) preview(undefined)
    if (all.every((i) => next[i] !== undefined)) {
      if (!ids.length) clear()
      else void run((s) => validateSet(proposal, ids, s, 'apply'))
      return
    }
    if (exact) preview(saved.out)
  }
  async function validateSet(
    group: Proposal,
    ids: number[],
    signal: AbortSignal,
    action: 'check' | 'preview' | 'apply',
  ) {
    const j = group.job
    ensure(j, signal)
    const next = revisedSource(group, ids)
    const candidate = { ...j.base, files: { ...j.base.files, [j.file]: next } }
    if (j.proseOnly) checkProse(j.source, next)
    checkReferences(j.base.files, candidate.files)
    status('Checking LaTeX…')
    const out = cache.current?.text === next ? cache.current.out : await validate(candidate, signal)
    ensure(j, signal)
    cache.current = { text: next, out }
    if (action === 'apply') {
      accept(candidate, out)
      clear()
      reply('Changes saved. Restore the previous version in History.')
    } else if (action === 'preview') preview(out)
  }
  async function run(fn: (signal: AbortSignal) => Promise<void>) {
    if (abort.current) return
    abort.current = new AbortController()
    try {
      await fn(abort.current.signal)
    } catch (e) {
      reply(
        abort.current.signal.aborted
          ? 'Stopped. Your source is unchanged.'
          : diagnostic((e as Error).message).issue.slice(0, 360),
      )
    } finally {
      abort.current = null
      status('')
    }
  }
  async function sendRequest(type: 'ask' | 'edit', j: Request, request: string, signal: AbortSignal) {
    try {
      const result =
        j.route === 'Browser' && !demo
          ? await onDevice(j, signal)
          : await api(
              type,
              {
                model: j.model,
                credential: j.credential,
                effort: j.effort,
                workspace: j.workspace,
                file: j.file,
                request,
                target: j.target,
                context: j.context,
                confirm: true,
              },
              signal,
            )
      if (!demo) chat.reportUsage(j.display, result.usage)
      return result
    } finally {
      if (j.credential) refreshConnectionStatus()
    }
  }
  function send(j: Request, manual?: string) {
    const { mode } = j
    confirm(undefined)
    if (j.readOnly) {
      chat.askQuestion(j.file, j.request, async (signal) => {
        const { text } = manual
          ? {
              text:
                j.workspace && /^(?:\x60\x60\x60(?:json)?\s*)?\{/.test(manual)
                  ? manual
                  : JSON.stringify({ note: manual, edits: [] }),
            }
          : await sendRequest('ask', j, j.request, signal)
        signal.throwIfAborted()
        const result = parseAnswer(text, j.target)
        if (j.workspace && result.action !== undefined) {
          if (result.edits.length) throw Error('Request one workspace action at a time.')
          ensure(j, signal)
          return controls.request(result.action, 'model', j.base, signal)
        }
        if (result.edits.length)
          throw Error('This response suggested edits. Open the source tab to request changes.')
        return result.note
      })
      return
    }
    void run(async (signal) => {
      let request = j.request
      for (let round = 0; round < 2; round++) {
        ensure(j, signal)
        status(round ? 'Revising the proposal…' : manual ? 'Reading the response…' : 'Thinking…')
        const { text } = manual ? { text: manual } : await sendRequest('edit', j, request, signal)
        ensure(j, signal)
        let result
        try {
          result = parseReview(text, j.target)
        } catch (error) {
          if (round || j.route !== 'Connected') throw error
          request =
            j.request +
            '\nReturn valid JSON only. Each before must match the original target exactly once. Include enough surrounding text to distinguish repeats. Escape LaTeX backslashes.'
          continue
        }
        if (!result.edits.length) {
          chat.append({ file: j.file, request: j.request, answer: result.note })
          return
        }
        const group = { ...result, job: j }
        const all = result.edits.map((_, i) => i)
        const candidateText = revisedSource(group, all)
        const protectedEdit =
          !j.target ||
          !!j.proseOnly ||
          j.route !== 'Connected' ||
          /\.bib$/i.test(j.file) ||
          caution(result.edits) ||
          caution([{ before: j.source, after: candidateText }])
        try {
          const action =
            mode === 'Manual' ? 'check' : mode === 'Autopilot' && !protectedEdit ? 'apply' : 'preview'
          await validateSet(group, all, signal, action)
        } catch (error) {
          ensure(j, signal)
          if (
            round ||
            j.route !== 'Connected' ||
            /timed out|current build|unavailable|failed to fetch|memory/i.test((error as Error).message)
          )
            throw error
          request =
            j.request +
            '\nYour previous proposal failed local validation. Check LaTeX and use only existing citation keys. Return edits against the original.'
          continue
        }
        if (mode !== 'Autopilot' || protectedEdit) {
          choose(mode === 'Autopilot' ? 'Assisted' : mode)
          review(group)
          scroll.current = 0
          jump(0)
          setDecisions([])
          reply(protectedEdit ? 'Check numbers, math, commands or citations before applying.' : '')
        }
        chat.append({ file: j.file, request: j.request, answer: result.note })
        if (chatting) editSource()
        else chat.expand(false)
        break
      }
    })
  }
  const activity = reading
    ? 'Reading PDF…'
    : working ||
      (pending ? (localCommand(chat.current.sending ?? '') ? 'Running command…' : 'Thinking…') : '')
  return (
    <div className={'assistant' + (proposal ? ' reviewing' : '')}>
      <ThreadBar
        chat={chat}
        sending={chat.current.sending || (working && !proposal ? question : undefined)}
        locked={!!working || !!proposal || reading}
        onSwitch={() => reply('')}
      />
      {chat.current.error && <small role="alert">{chat.current.error}</small>}
      {note && (
        <div role="status" className="reply row">
          <div className="fill">{note}</div>
          <button onClick={() => reply('')} aria-label="Dismiss">
            <X />
          </button>
        </div>
      )}
      {proposal &&
        reviewMount.current &&
        createPortal(
          <div className="proposal row" role="group" aria-label="Review edits">
            {all.length > 1 && (
              <>
                <button
                  aria-label="Previous change"
                  title="Previous change"
                  onClick={() => goTo(cursor - 1)}
                >
                  <ChevronUp />
                </button>
                <span aria-live="polite">
                  {cursor + 1} / {all.length}
                </span>
                <button aria-label="Next change" title="Next change" onClick={() => goTo(cursor + 1)}>
                  <ChevronDown />
                </button>
              </>
            )}
            <span className="fill" />
            {working && (
              <button
                aria-label="Stop review"
                title="Stop review"
                onClick={() => abort.current?.abort()}
              >
                <Square />
              </button>
            )}
            {!working && !previewing && !!remaining.length && (
              <button
                aria-label={checked.length ? 'Preview selected' : 'Preview all'}
                title={checked.length ? 'Preview selected' : 'Preview all'}
                disabled={locked}
                onClick={() =>
                  void run((s) =>
                    validateSet(proposal, checked.length ? checked : remaining, s, 'preview'),
                  )
                }
              >
                <Eye />
              </button>
            )}
            <button onClick={clear} disabled={!!working}>
              Undo all
            </button>
            <button
              className="primary"
              disabled={locked || !remaining.length}
              onClick={() => void run((s) => validateSet(proposal, remaining, s, 'apply'))}
            >
              <Check />
              {remaining.length === all.length ? 'Keep all' : 'Keep ' + remaining.length}
            </button>
          </div>,
          reviewMount.current,
        )}
      {!proposal &&
        !working &&
        !note &&
        !pending &&
        !chat.current.turns.length &&
        !chat.current.error && (
          <div className="chatIntro">
            <h2>
              {pdfMode
                ? 'Ask about the PDF'
                : projectMode
                  ? 'Ask about your project'
                  : sourceMode
                    ? 'Ask about your document'
                    : 'Ask a question'}
            </h2>
            <p>
              {pdfMode
                ? pdfName
                : projectMode
                  ? p.name
                  : sourceMode
                    ? selection
                      ? selection + ' characters selected'
                      : file
                    : 'Chat history only'}
            </p>
            <div className="chatPrompts">
              {(scope === 'General'
                ? ['Explain a concept', 'Help me with LaTeX']
                : ['Summarize this paper', 'Verify this equation', 'Tighten the writing']
              ).map((label, index) => (
                <button
                  key={label}
                  aria-label={label}
                  onClick={() => {
                    if (label === 'Tighten the writing') editSource()
                    ask(label)
                    prompt.current?.focus()
                  }}
                >
                  {scope === 'General' ? (
                    <MessagesSquare />
                  ) : index === 0 ? (
                    <AlignLeft />
                  ) : index === 1 ? (
                    <Radical />
                  ) : (
                    <Feather />
                  )}
                  <span>{label}</span>
                </button>
              ))}
              <button onClick={() => showGuide(true)}>
                <Command />
                <span>Workspace actions</span>
              </button>
            </div>
          </div>
        )}
      {guide && (
        <Modal title="Workspace actions" close={() => showGuide(false)}>
          <p>
            Try a command in Chat or the source editor. These examples run locally, even without a model.
          </p>
          <div className="choices">
            {(
              [
                [ZoomIn, 'Zoom to 150%'],
                [Files, 'Create 10 PDFs'],
                [Layers, 'Build PDF'],
                [FolderOpen, 'Open ' + (/\s/.test(p.main) ? '"' + p.main + '"' : p.main)],
                [HardDriveDownload, 'Export source ZIP'],
                [MessageSquare, 'Show comments'],
                [Link2, 'Open MCP'],
                [Plug, 'Open AI connections'],
              ] as const
            ).map(([Icon, text]) => (
              <button
                key={text}
                onClick={() => {
                  showGuide(false)
                  ask(text)
                  requestAnimationFrame(() => prompt.current?.focus())
                }}
              >
                <Icon />
                {text}
              </button>
            ))}
          </div>
          <small>
            For custom requests, select Project in Chat. A model can propose edits across files or named
            PDF versions. Review each action before it runs.
          </small>
        </Modal>
      )}
      {activity && (
        <div className="activity" role="status">
          {activity}
        </div>
      )}
      {proposal && <div className="reviewSummary">{proposal.note}</div>}
      <div className="composer">
        {chatting && editing && !command && <small>Review changes to {file}</small>}
        {sourceMode && !projectMode && selection > 0 && <small>{selection} characters selected</small>}
        <div className="draft">
          <textarea
            ref={prompt}
            disabled={!!pending || reading || !!working}
            rows={1}
            maxLength={15000}
            aria-label="Message Leafset"
            placeholder={
              activity
                ? ''
                : pdfMode
                  ? 'Ask about this PDF…'
                  : projectMode
                    ? 'Ask about this project or request a change…'
                    : !sourceMode
                      ? 'Ask a question…'
                      : selection
                        ? 'Ask about the selection…'
                        : chatting
                          ? 'Ask about this document…'
                          : 'Describe an edit or ask a question…'
            }
            value={working ? '' : question}
            onChange={(e) => ask(e.target.value)}
            onKeyDown={(e) => {
              // Modified Enter belongs to editing or workspace shortcuts, including Build.
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.ctrlKey &&
                !e.metaKey &&
                !e.altKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault()
                if (!working && !proposal && (!busy || !editing)) void start()
              }
            }}
          />
          {canPreview && question.trim() && !pending && !working && !reading && !proposal && (
            <button
              type="button"
              className="previewRequest"
              aria-label="Preview request"
              disabled={editing && busy}
              onClick={() => void start(true)}
              title="Preview request and document context"
            >
              <Eye aria-hidden="true" />
              <span>Preview</span>
            </button>
          )}
        </div>
        <div className="row">
          <button title="Add files to project" aria-label="Attach files" onClick={attach}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2 8h12M8 2v12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <ComposerTool key={chat.current.id} disabled={!!proposal || !!working || !!pending}>
            {(close) => (
              <InputTools
                close={close}
                links={account.links}
                connect={(provider) => account.connections(provider, p, true)}
                reportUsage={chat.reportUsage}
                view={view}
                insert={insert}
                pdf={pdf}
                canAppend={15000 - question.length - (question ? 1 : 0)}
                append={(text) => ask(question ? question + ' ' + text : text)}
              />
            )}
          </ComposerTool>
          {chatting ? (
            <select
              aria-label="Chat context"
              title="Choose what to ask about"
              value={scope}
              disabled={reading || !!pending || !!working || !!proposal}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="Document">{pdf ? 'PDF' : 'Document'}</option>
              {pdf && <option value="Source">Source</option>}
              <option value="Edit">Edit source</option>
              <option value="Project">Project</option>
              <option value="General">General</option>
            </select>
          ) : (
            <select
              disabled={!!proposal || !!working}
              value={mode}
              onChange={(e) => choose(e.target.value)}
              title={
                mode === 'Manual'
                  ? 'Approve each change'
                  : mode === 'Assisted'
                    ? 'Review a batch of edits'
                    : 'Automatically apply validated edits'
              }
              aria-label="Editing mode"
            >
              {['Manual', 'Assisted', 'Autopilot'].map((m) => (
                <option
                  key={m}
                  value={m}
                  data-note={
                    m === 'Manual'
                      ? 'Approve each change'
                      : m === 'Assisted'
                        ? 'Review a batch of edits'
                        : 'Apply validated edits automatically'
                  }
                >
                  {m}
                </option>
              ))}
            </select>
          )}
          <span className="fill" />
          {working || pending ? (
            <>
              <button
                aria-label="Stop AI"
                onClick={() => (pending ? pending.abort() : abort.current?.abort())}
              >
                <Square />
              </button>
            </>
          ) : (
            <>
              {command ? (
                <small className="localCommand">Local</small>
              ) : (
                <ModelPicker account={account} task={task} project={p} />
              )}
              <ComposerTool voice key={'voice-' + chat.current.id} disabled={reading || !!proposal}>
                {(close) => (
                  <VoiceTools
                    close={close}
                    links={account.links}
                    connect={() => account.connections('Sarvam', p, true)}
                    selection={() => {
                      const state = view.current?.state
                      return state?.sliceDoc(state.selection.main.from, state.selection.main.to) ?? ''
                    }}
                    draft={question}
                    append={(text) => {
                      ask(question ? question + ' ' + text : text)
                      requestAnimationFrame(() => prompt.current?.focus())
                    }}
                  />
                )}
              </ComposerTool>
              <button
                className="send primary"
                aria-label="Send message"
                onClick={() => void start()}
                disabled={reading || (editing && busy) || !!proposal || !question.trim()}
              >
                <ArrowUp />
              </button>
            </>
          )}
        </div>
      </div>
      {(command || demo || chat.current.usage) && (
        <div className="usage">
          {command
            ? 'Runs on this device'
            : demo
              ? 'Simulated AI'
              : chat.current.usage && (
                  <Suspense fallback={null}>
                    <TokenUsage usage={chat.current.usage} />
                  </Suspense>
                )}
        </div>
      )}
      {job && !job.credential && job.route !== 'Browser' && job.route !== 'Connected' ? (
        <Modal title={'Use ' + job.route} close={() => confirm(undefined)}>
          <Handoff
            app={job.route as App}
            image={!!job.image}
            prompt={job.image ? job.request : packagePrompt(job)}
            chat={!!job.readOnly}
            attach={() => {
              confirm(undefined)
              attach()
            }}
            submit={(text) => {
              if (!job.readOnly) parseReview(text, job.target)
              send(job, text)
            }}
          />
        </Modal>
      ) : (
        job && (
          <Modal title="Review what you share" close={() => confirm(undefined)}>
            <div className="requestMeta">
              <strong>
                {job.display}
                {job.effort && ' · ' + job.effort}
              </strong>
              <span>{job.readOnly ? (job.workspace ? 'Document chat' : 'General chat') : job.mode}</span>
            </div>
            <div className="requestBody">
              <div className="requestText" tabIndex={0} role="region" aria-label="Request content">
                <h3>Message</h3>
                <div className="requestMessage">{job.request}</div>
                {job.target && (
                  <h3>
                    {job.file} <span>· {job.target.length.toLocaleString()} characters</span>
                  </h3>
                )}
                {job.target && <pre>{job.target}</pre>}
              </div>
              <details>
                <summary>Additional context</summary>
                <code tabIndex={0}>{JSON.stringify(job.context, null, 2)}</code>
              </details>
            </div>
            <small>
              {job.readOnly ? (
                <>
                  {job.partial &&
                    (job.source
                      ? 'Only selected excerpts are included. '
                      : 'Leafset searches the first 32 PDF pages or 48,000 characters. ')}
                  {job.workspace
                    ? 'Includes the project outline, file names and workspace state. Review proposed actions before they run.'
                    : 'General chat includes recent conversation only.'}
                </>
              ) : (
                <>
                  {job.route === 'Browser' || job.credential
                    ? 'Review suggested edits before applying them.'
                    : job.mode === 'Autopilot'
                      ? 'Validated edits apply automatically. Sensitive changes pause for review.'
                      : job.mode === 'Manual'
                        ? 'Approve each edit individually.'
                        : 'Review the batch and choose which edits to apply.'}
                  {job.route === 'Connected' &&
                    ' Leafset checks the proposed LaTeX and may request one correction.'}
                </>
              )}
            </small>
            <div className="formActions">
              <button onClick={() => confirm(undefined)}>Back to draft</button>
              <button className="primary submit" onClick={() => send(job)}>
                {job.route === 'Browser'
                  ? 'Run locally'
                  : demo
                    ? 'Simulate response'
                    : job.credential
                      ? 'Send to ' + job.route.slice(4)
                      : 'Send to ChatGPT'}
              </button>
            </div>
          </Modal>
        )
      )}
    </div>
  )
}
