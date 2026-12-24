import { InputTools } from './InputTools'
import { present } from './inline'
import { ThreadBar, type Threads } from './Threads'
import { demo } from './mode'
import { useState, useRef, useEffect } from 'react'
import { ArrowUp, Paperclip, Square, Check, X, LoaderCircle } from 'lucide-react'
import { apply, api, caution, checkReferences, parseReview, contextFor, type Review } from './changes'
import { type Project, textOf } from './project'
import type { Account } from './main'
import { Modal } from './Library'
import type { EditorView } from '@codemirror/view'
import { diagnostic, type Output } from './compile'

type Request = {
  model: string
  display: string
  source: string
  from: number
  to: number
  file: string
  request: string
  target: string
  context: ReturnType<typeof contextFor> & { conversation: Threads['recent'] }
  base: Project
}
type Proposal = Review & { job: Request }
type Props = {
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
  current: () => Project
  busy: boolean
}
export function Assistant({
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
  current,
  busy,
}: Props) {
  const [mode, choose] = useState('Assisted')
  const {
    ask,
    current: { draft: question },
  } = chat
  const [note, reply] = useState('')
  const [proposal, review] = useState<Proposal>()
  const [job, confirm] = useState<Request>()
  const [working, status] = useState('')
  const [allowed, allow] = useState(false)
  const [checked, toggle] = useState<number[]>([])
  const abort = useRef<AbortController | null>(null)
  const cache = useRef<{ text: string; out: Output } | null>(null)
  const prompt = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!proposal || !view.current) return
    const editor = view.current
    present(
      editor,
      proposal.job,
      proposal.edits.filter((_, i) => checked.includes(i)),
    )
    return () => {
      if (editor.dom.isConnected) present(editor, proposal.job, [])
    }
  }, [proposal, checked, view])
  function clear() {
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
    if (proposal && p.files !== proposal.job.base.files) {
      clear()
      reply('The source changed. Ask again using the current version.')
    }
  }, [p.files])
  function start() {
    if (!account.session.sharing) {
      account.connect()
      return
    }
    if (!account.model) {
      account.settings()
      return
    }
    const src = textOf(p.files, file)
    const selection = view.current?.state.selection.main
    // CodeMirror counts one character per line break, even in Windows source files.
    const offset = (position: number) => {
      if (!src.includes('\r\n')) return position
      let end = position
      for (let n = 0; n < end && n < src.length; n++) if (src[n] === '\r' && src[n + 1] === '\n') end++
      return end
    }
    const from = selection && !selection.empty ? offset(selection.from) : 0,
      to = selection && !selection.empty ? offset(selection.to) : src.length
    const target = src.slice(from, to)
    if (!target.trim() || !question.trim()) {
      reply('Open a non-empty text file and describe your edit.')
      return
    }
    if (target.length > 50000 || question.length > 15000) {
      reply('Select a shorter section or shorten your request.')
      return
    }
    confirm({
      model: account.model.slug,
      display: account.model.displayName,
      base: p,
      source: src,
      file,
      from,
      to,
      target,
      request: question,
      context: { ...contextFor(p.files, file, question, target, from), conversation: chat.recent },
    })
    allow(false)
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
  async function validateSet(group: Proposal, ids: number[], signal: AbortSignal, commit: boolean) {
    const j = group.job
    ensure(j, signal)
    const selected = group.edits.filter((_, i) => ids.includes(i))
    const replacement = apply(j.target, selected)
    const next = j.source.slice(0, j.from) + replacement + j.source.slice(j.to)
    const candidate = { ...j.base, files: { ...j.base.files, [j.file]: next } }
    checkReferences(j.base.files, candidate.files)
    status('Checking LaTeX…')
    const out = cache.current?.text === next ? cache.current.out : await validate(candidate, signal)
    ensure(j, signal)
    cache.current = { text: next, out }
    if (commit) {
      accept(candidate, out)
      clear()
      reply('Changes saved. Restore the previous version in History.')
    } else preview(out)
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
  function send(j: Request) {
    confirm(undefined)
    void run(async (signal) => {
      let request = j.request
      for (let round = 0; round < 3; round++) {
        ensure(j, signal)
        status(round ? 'Repairing the proposal…' : 'Reviewing your request…')
        const { text } = await api(
          'edit',
          { model: j.model, file: j.file, request, target: j.target, context: j.context, confirm: true },
          signal,
        )
        ensure(j, signal)
        const result = parseReview(text, j.target)
        if (!result.edits.length) {
          chat.append({ file: j.file, request: j.request, answer: result.note })
          return
        }
        const group = { ...result, job: j }
        const all = result.edits.map((_, i) => i)
        const candidateText =
          j.source.slice(0, j.from) + apply(j.target, result.edits) + j.source.slice(j.to)
        const protectedEdit =
          /\.bib$/i.test(j.file) ||
          caution(result.edits) ||
          caution([{ before: j.source, after: candidateText }])
        try {
          await validateSet(group, all, signal, mode === 'Autopilot' && !protectedEdit)
        } catch (error) {
          ensure(j, signal)
          if (round === 2) throw error
          request =
            j.request +
            '\nYour previous proposal failed local validation. Check LaTeX and use only existing citation keys. Return edits against the original.'
          continue
        }
        if (mode !== 'Autopilot' || protectedEdit) {
          choose(mode === 'Autopilot' ? 'Assisted' : mode)
          review(group)
          toggle(mode === 'Manual' ? [] : all)
          reply(protectedEdit ? 'Check numbers, math, commands or citations before applying.' : '')
        }
        chat.append({ file: j.file, request: j.request, answer: result.note })
        chat.expand(false)
        break
      }
    })
  }
  return (
    <div className="assistant">
      <ThreadBar chat={chat} locked={!!working || !!proposal} onSwitch={() => reply('')} />
      {note && (
        <div role="status" className="reply row">
          <div className="fill">{note}</div>
          <button onClick={() => reply('')} aria-label="Dismiss">
            <X />
          </button>
        </div>
      )}
      {proposal && (
        <div className="proposal">
          <b>{proposal.note}</b>
          <div className="reviewHead">
            <span>
              {checked.length} of {proposal.edits.length} selected
            </span>
            {proposal.edits.length > 1 && (
              <button
                disabled={!!working}
                onClick={() => {
                  toggle(checked.length === proposal.edits.length ? [] : proposal.edits.map((_, i) => i))
                  preview(undefined)
                }}
              >
                {checked.length === proposal.edits.length ? 'Clear all' : 'Select all'}
              </button>
            )}
          </div>
          {proposal.edits.map((e, i) => (
            <label className="diff" key={i}>
              <input
                type="checkbox"
                disabled={!!working}
                checked={checked.includes(i)}
                onChange={() => {
                  toggle(checked.includes(i) ? checked.filter((v) => i !== v) : [...checked, i])
                  preview(undefined)
                }}
              />
              <span>
                <del>{e.before}</del>
                <ins>{e.after}</ins>
              </span>
            </label>
          ))}
          <div className="row">
            <button onClick={clear} disabled={!!working}>
              Reject
            </button>
            <span className="fill" />
            <button
              className="primary"
              disabled={!checked.length || busy || !!working}
              onClick={() => void run((s) => validateSet(proposal, checked, s, true))}
            >
              <Check />
              Apply {checked.length}
            </button>
          </div>
        </div>
      )}
      {!proposal && !working && !note && !question && !chat.current.turns.length && (
        <div className="chatIntro">
          <h2>What would you like to edit?</h2>
          <p>{selection ? selection + ' characters selected' : file}</p>
          {[
            'Tighten the writing',
            'Check LaTeX syntax',
            'Summarize this paper',
            'Verify this equation',
          ].map((label) => (
            <button
              key={label}
              className="outline"
              onClick={() => {
                ask(label)
                prompt.current?.focus()
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="composer">
        {selection > 0 && <small>{selection} characters selected</small>}
        <textarea
          ref={prompt}
          rows={1}
          maxLength={15000}
          aria-label="Message Leafset"
          placeholder={working || (selection ? 'Ask about the selection…' : 'Ask about this document…')}
          value={question}
          onChange={(e) => ask(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (!working && !proposal && !busy) start()
            }
          }}
        />
        <div className="row">
          <button title="Add files to project" aria-label="Attach files" onClick={attach}>
            <Paperclip />
          </button>
          <InputTools
            key={chat.current.id}
            view={view}
            insert={insert}
            dictate={(s) => {
              ask((question + ' ' + s).trim())
              prompt.current?.focus()
            }}
            notify={reply}
            disabled={!!proposal || !!working}
          />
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
          <span className="fill" />
          {working ? (
            <>
              <LoaderCircle className="spin" />
              <button aria-label="Stop AI" onClick={() => abort.current?.abort()}>
                <Square />
              </button>
            </>
          ) : (
            <>
              {account.session.sharing && account.model ? (
                <select
                  className="modelPicker"
                  aria-label="ChatGPT model"
                  value={account.model.slug}
                  disabled={!!working}
                  onChange={(e) => account.select(e.target.value)}
                >
                  {account.models.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              ) : (
                <button
                  className="provider"
                  disabled={account.loading}
                  onClick={account.session.sharing ? account.settings : account.connect}
                >
                  {account.loading
                    ? 'Loading…'
                    : account.session.sharing
                      ? 'Choose model'
                      : 'Connect ChatGPT'}
                </button>
              )}
              <button
                className="send primary"
                aria-label="Send message"
                onClick={start}
                disabled={busy || !!proposal || !question.trim()}
              >
                <ArrowUp />
              </button>
            </>
          )}
        </div>
      </div>
      {account.session.sharing &&
        (demo ? (
          <div className="usage">Developer preview · Simulated AI</div>
        ) : (
          <div className="usage">
            Using ChatGPT plan{' '}
            <a target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
              Manage usage ↗
            </a>
          </div>
        ))}
      {job && (
        <Modal title="Review what you share" close={() => confirm(undefined)}>
          <p>
            {job.display} · {mode} · {job.file} · {job.target.length.toLocaleString()} characters
          </p>
          <p>
            {mode === 'Autopilot'
              ? 'Automatically apply validated edits in this target. Sensitive changes pause for review.'
              : mode === 'Manual'
                ? 'Approve each edit individually.'
                : 'Review a batch and choose which edits to apply.'}{' '}
            Leafset validates in a separate build and can make up to two repair requests.
          </p>
          <details>
            <summary>Request and exact document context</summary>
            <pre>
              {job.request + '\n\n' + job.target + '\n\n' + JSON.stringify(job.context, null, 2)}
            </pre>
          </details>
          <p>
            {demo
              ? 'This preview uses a sample response. No sign-in required.'
              : 'ChatGPT receives the text above. Attached images and PDF contents stay local.'}
          </p>
          <label className="row">
            <input type="checkbox" checked={allowed} onChange={(e) => allow(e.target.checked)} />
            {demo
              ? 'Preview this request locally. No content will be sent.'
              : 'I checked my plan allowance and disabled extra credit use.'}
          </label>
          <button className="primary submit" disabled={!allowed} onClick={() => send(job)}>
            {demo ? 'Simulate response' : 'Send to ChatGPT'} <ArrowUp />
          </button>
        </Modal>
      )}
    </div>
  )
}
