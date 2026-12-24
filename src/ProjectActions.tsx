import { useEffect, useRef, useState, type RefObject } from 'react'
import { Download, Check, Square, LoaderCircle } from 'lucide-react'
import { actionLabel, parseAction, proposedSource, type Action, type ViewAction } from './commands'
import { type Project, snapshot, textOf } from './project'
import { type useBuild } from './useBuild'
import { pdfBatch } from './pdfBatch'
import { Modal, zipProject } from './Library'
import { download } from './storage'
import { diagnostic } from './compile'
import './projectActions.css'

type Origin = 'local' | 'model' | 'mcp'
type Plan = {
  base: Project
  action: Action
  candidate?: Project
  origin: Origin
  signal: AbortSignal
  resolve: (result: string) => void
  detach: () => void
}
type Options = {
  latest: RefObject<Project>
  engine: ReturnType<typeof useBuild>
  change: (delta: Partial<Project>, why?: string) => void
  flush: () => Promise<boolean>
  navigate: (action: ViewAction) => string
  updated: (action: Action) => void
  state: () => Record<string, unknown>
}
function sourceUnchanged(base: Project, current: Project) {
  return (
    base.files === current.files &&
    base.main === current.main &&
    base.engine === current.engine &&
    base.name === current.name
  )
}
function viewAction(action: Action): action is ViewAction {
  return (
    action.type === 'zoom' ||
    action.type === 'page' ||
    action.type === 'open_file' ||
    action.type === 'panel'
  )
}
export function useProjectActions(options: Options) {
  const { latest, change, flush, engine, navigate, updated, state } = options
  const [plan, set] = useState<Plan>()
  const pending = useRef<Plan | undefined>(undefined)
  const job = useRef<AbortController | undefined>(undefined)
  const last = useRef('')
  const [progress, report] = useState('')
  const [error, warn] = useState('')
  const [busy, working] = useState(false)
  function finish(plan: Plan, message: string) {
    if (pending.current !== plan) return
    plan.detach()
    pending.current = undefined
    last.current = message
    set(undefined)
    plan.resolve(message)
  }
  useEffect(
    () => () => {
      job.current?.abort()
      pending.current?.detach()
      pending.current = undefined
    },
    [],
  )
  function request(
    input: unknown,
    origin: Origin,
    base: Project,
    signal: AbortSignal,
  ): string | Promise<string> {
    signal.throwIfAborted()
    if (pending.current || job.current) throw Error('Finish the current action first.')
    if (!sourceUnchanged(base, latest.current))
      throw Error('The project changed. Ask again with the latest version.')
    const action = parseAction(base, input)
    if (viewAction(action) && origin !== 'model') {
      const message = navigate(action)
      last.current = message
      return message
    }
    const candidate = proposedSource(base, action)
    const label = actionLabel(action)
    const waiting = 'Awaiting approval in Leafset · ' + label
    const response = new Promise<string>((resolve) => {
      const stop = () => {
        job.current?.abort()
        finish(draft, 'Request cancelled.')
      }
      const draft: Plan = {
        base,
        candidate,
        action,
        origin,
        signal,
        resolve,
        detach: () => signal.removeEventListener('abort', stop),
      }
      signal.addEventListener('abort', stop, { once: true })
      pending.current = draft
      last.current = waiting
      set(draft)
      warn('')
      report('')
    })
    return origin === 'mcp' ? waiting : response
  }
  async function apply(plan: Plan) {
    if (job.current || pending.current !== plan) return
    const { base, candidate, action } = plan
    const label = actionLabel(action)
    const controller = new AbortController()
    job.current = controller
    const { signal } = controller
    working(true)
    warn('')
    function check() {
      plan.signal.throwIfAborted()
      signal.throwIfAborted()
      if (!sourceUnchanged(base, latest.current))
        throw Error('The project changed. Discard this action and try again.')
    }
    try {
      check()
      // Recheck collaborative comments and file constraints at the moment of approval.
      if (base.comments !== latest.current.comments && (candidate || action.type === 'comment'))
        throw Error('Comments changed. Discard this action and try again.')
      if (viewAction(action)) {
        finish(plan, navigate(action))
        return
      }
      let result = label + ' · Done'
      if (candidate) {
        report('Checking LaTeX…')
        const output = await engine.validate(candidate, signal)
        check()
        if (latest.current.comments !== base.comments)
          throw Error('Comments changed during review. Try again.')
        change(snapshot(candidate), 'Before workspace action')
        engine.accept(candidate, output)
        updated(action)
        result = label + ' · Applied. Restore the previous source in History.'
      } else if (action.type === 'pdf_batch') {
        const bytes = await pdfBatch(
          base,
          action.request,
          async (next) => {
            check()
            const { pdf } = await engine.validate(next, signal)
            check()
            return pdf
          },
          signal,
          (done, total) => report('Building PDFs · ' + done + ' / ' + total),
        )
        check()
        download(base.name + ' - PDFs.zip', bytes, 'application/zip')
        result = label + ' · ZIP download started.'
      } else if (action.type === 'export_zip') {
        zipProject(base)
        result = 'Source ZIP download started.'
      } else if (action.type === 'build' || action.type === 'export_pdf') {
        report('Building PDF…')
        const output = await engine.validate(base, signal)
        check()
        engine.accept(base, output)
        updated(action)
        if (action.type === 'export_pdf') {
          download(base.name + '.pdf', output.pdf, 'application/pdf')
          result = 'PDF download started.'
        }
      } else if (action.type === 'auto_build') engine.automatic(action.value)
      else if (action.type === 'checkpoint') change({}, 'Saved checkpoint')
      else if (action.type === 'rename_project') change({ name: action.name })
      else if (action.type === 'comment') {
        const { file, line, text } = action
        const comments = latest.current.comments ?? {}
        const note = {
          id: crypto.randomUUID(),
          body: text,
          author: 'Leafset',
          line,
          quote: textOf(base.files, file)
            .split(/\r\n?|\n/)
            [line - 1].slice(0, 200),
        }
        change({ comments: { ...comments, [file]: [...(comments[file] ?? []), note] } })
      }
      if (
        candidate ||
        action.type === 'checkpoint' ||
        action.type === 'rename_project' ||
        action.type === 'comment'
      ) {
        if (!(await flush())) result = label + ' · Local save failed. Export your work before leaving.'
      }
      finish(plan, result)
    } catch (e) {
      if (signal.aborted) finish(plan, 'Action cancelled.')
      else {
        const reason = diagnostic((e as Error).message).issue.slice(0, 360)
        last.current = label + ' · ' + reason
        warn(reason)
      }
    } finally {
      working(false)
      report('')
      job.current = undefined
    }
  }
  const discard = () => {
    if (plan && !job.current) finish(plan, 'Discarded · ' + actionLabel(plan.action))
  }
  const review = plan && (
    <Modal title="Review workspace action" close={discard}>
      <div className="actionReview">
        <small>
          {plan.origin === 'mcp'
            ? 'Local agent'
            : plan.origin === 'model'
              ? 'Model proposal'
              : 'Local command'}{' '}
          · {plan.base.name}
        </small>
        <h3>{actionLabel(plan.action)}</h3>
        <Details action={plan.action} base={plan.base} />
        {plan.candidate && (
          <p>Leafset will compile the changes and keep the previous source in History.</p>
        )}
        {plan.base.shared &&
          (plan.candidate ||
            plan.action.type === 'comment' ||
            plan.action.type === 'rename_project') && (
            <p>Connected collaborators will receive this change.</p>
          )}
        {error && <p role="alert">{error}</p>}
        {busy ? (
          <div className="row">
            <LoaderCircle className="spin" />
            <span className="fill" role="status">
              {progress || 'Saving…'}
            </span>
            <button onClick={() => job.current?.abort()}>
              <Square />
              Stop
            </button>
          </div>
        ) : (
          <div className="row">
            <button onClick={discard}>Discard</button>
            <span className="fill" />
            <button className="primary" onClick={() => void apply(plan)}>
              {['pdf_batch', 'export_zip', 'export_pdf'].includes(plan.action.type) ? (
                <>
                  <Download />
                  Download {plan.action.type === 'export_pdf' ? 'PDF' : 'ZIP'}
                </>
              ) : (
                <>
                  <Check />
                  {plan.candidate ? 'Build and apply' : 'Confirm'}
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
  return {
    request,
    review,
    state: () => ({ ...state(), lastAction: last.current || undefined }),
    pending: () => !!pending.current,
  }
}
export type ProjectActions = ReturnType<typeof useProjectActions>
function Details({ action: a, base }: { action: Action; base: Project }) {
  if (a.type === 'pdf_batch')
    return 'count' in a.request ? (
      <p>
        One ZIP with identical copies of {base.main}, numbered in order. Your source stays unchanged.
      </p>
    ) : (
      <>
        <p>Leafset builds temporary versions and downloads one ZIP. Your source stays unchanged.</p>
        {a.request.variants.map((v) => (
          <details key={v.name}>
            <summary>
              {v.name} · {v.main || base.main}
            </summary>
            {v.file ? (
              <>
                <small>{v.file}</small>
                <pre>
                  <del>{v.before}</del>
                  {'\n'}
                  <ins>{v.after}</ins>
                </pre>
              </>
            ) : (
              <p>Original source</p>
            )}
          </details>
        ))}
      </>
    )
  if (a.type === 'edit_files')
    return (
      <>
        {a.edits.map((edit, i) => (
          <div key={i}>
            <small>{edit.file}</small>
            <pre>
              <del>{edit.before}</del>
              {'\n'}
              <ins>{edit.after || '(Delete passage)'}</ins>
            </pre>
          </div>
        ))}
      </>
    )
  if (a.type === 'comment' || a.type === 'new_file') return a.text ? <pre>{a.text}</pre> : null
  if (a.type === 'remove_file') return <p>This removes the file from the project.</p>
  if (a.type === 'export_zip') return <p>Includes all {Object.keys(base.files).length} project files.</p>
  if (a.type === 'export_pdf' || a.type === 'build')
    return (
      <p>
        {base.main} · {base.engine}
      </p>
    )
  return null
}
