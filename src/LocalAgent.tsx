import type { ProjectActions } from './ProjectActions'
import { useState, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { Cable, Copy, Check, Unplug } from 'lucide-react'
import { api, parseReview, apply, checkReferences, type Edit } from './changes'
import type { Project } from './project'
import type { Output } from './compile'
import { Modal } from './Library'
import { demo } from './mode'
import { hosted } from './hosted'
import { localOrigin } from './device'
import { useDevice, DeviceLink } from './DeviceLink'
type Link = { handle: string; token: string }
type Proposal = { base: Project; candidate: Project; file: string; edit: Edit }

function request(
  p: Project,
  name: string,
  args: Record<string, unknown>,
  propose: (draft: Proposal) => void,
) {
  if (name === 'list_files')
    return {
      name: p.name,
      main: p.main,
      engine: p.engine,
      files: Object.keys(p.files).map((path) => ({ path, text: typeof p.files[path] === 'string' })),
    }
  const { file, offset = 0, before, after } = args
  if (typeof file !== 'string' || !Object.hasOwn(p.files, file) || typeof p.files[file] !== 'string')
    throw Error('Choose an editable project file.')
  const value = p.files[file] as string
  if (name === 'read_text') {
    if (
      typeof offset !== 'number' ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > value.length
    )
      throw Error('Invalid offset.')
    return { file, offset, total: value.length, text: value.slice(offset, offset + 30000) }
  }
  if (
    name !== 'propose_edit' ||
    typeof before !== 'string' ||
    typeof after !== 'string' ||
    Math.max(before.length, after.length) > 30000
  )
    throw Error('Use one replacement up to 30,000 characters.')
  const draft = parseReview(JSON.stringify({ note: '', edits: [{ before, after }] }), value)
  const candidate = { ...p, files: { ...p.files, [file]: apply(value, draft.edits) } }
  checkReferences(p.files, candidate.files)
  propose({ base: p, candidate, file, edit: draft.edits[0] })
  return { status: 'Awaiting approval in Leafset. No files changed.' }
}

export function useLocalAgent(
  latest: RefObject<Project>,
  validate: (p: Project, s: AbortSignal) => Promise<Output>,
  accept: (p: Project, out: Output) => void,
  bridge: ProjectActions,
) {
  const actions = useRef(bridge)
  useLayoutEffect(() => {
    actions.current = bridge
  })
  const [link, connect] = useState<Link>(),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [copied, copy] = useState(false)
  const [draft, show] = useState<Proposal>()
  const pending = useRef<Proposal | undefined>(undefined)
  const processing = useRef<AbortController | null>(null)
  const [activity, note] = useState('')
  const paired = useDevice('agent')
  const endpoint = (hosted ? localOrigin : location.origin) + '/mcp'
  function clear() {
    pending.current = undefined
    show(undefined)
    warn('')
  }
  useEffect(() => {
    if (!link) return
    const { handle } = link
    const controller = new AbortController()
    const signal = controller.signal
    async function listen() {
      while (!signal.aborted) {
        const { id, name, args } = await api('agent-next', { handle }, signal)
        if (!id || signal.aborted) continue
        let result
        try {
          const workspace = actions.current
          if (name === 'workspace_state')
            result = { ...workspace.state(), reviewPending: workspace.pending() || !!pending.current }
          else if (name === 'workspace_action') {
            if (pending.current || document.querySelector('dialog[open]'))
              throw Error('Finish the open dialog in Leafset first.')
            result = { status: workspace.request(args, 'mcp', latest.current, signal) }
          } else
            result = request(latest.current, name, args, (d) => {
              if (workspace.pending()) throw Error('Finish the current workspace action first.')
              if (pending.current) throw Error('Finish reviewing the current edit first.')
              pending.current = d
              show(d)
            })
          note('Last request · ' + name.replaceAll('_', ' '))
        } catch (e) {
          result = { error: (e as Error).message }
        }
        await api('agent-reply', { handle, id, result }, signal)
      }
    }
    listen().catch((e) => {
      if (!signal.aborted) {
        connect(undefined)
        clear()
        warn(e.message)
      }
    })
    return () => {
      controller.abort()
      processing.current?.abort()
      void api('agent-stop', { handle }).catch(() => {})
    }
  }, [link])
  async function confirm(d: Proposal) {
    wait(true)
    warn('')
    const job = new AbortController()
    processing.current = job
    function check() {
      const p = latest.current
      if (p.files !== d.base.files || p.engine !== d.base.engine || p.main !== d.base.main)
        throw Error('The project changed. Discard this proposal and ask again.')
      job.signal.throwIfAborted()
    }
    try {
      check()
      const output = await validate(d.candidate, job.signal)
      check()
      accept(d.candidate, output)
      clear()
      note('Edit accepted · ' + d.file)
    } catch (e) {
      if (!job.signal.aborted) warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  const controls = (
    <div className="connectStack">
      <p>
        A trusted MCP client can read this project's text, navigate files and the PDF, and propose edits,
        builds and downloads. Review changes in Leafset. The client may send text to its provider.
      </p>
      {demo ? (
        <small>
          Use the local server on port 4173 for agent access. The developer preview stays isolated.
        </small>
      ) : hosted && !paired ? (
        <DeviceLink kind="agent" label="Connect for MCP" />
      ) : !link ? (
        <button
          className="primary"
          disabled={busy}
          onClick={async () => {
            warn('')
            wait(true)
            try {
              connect(await api('agent-start'))
              copy(false)
              note('Waiting for client')
            } catch (e) {
              warn((e as Error).message)
            } finally {
              wait(false)
            }
          }}
        >
          <Cable />
          Enable for this project
        </button>
      ) : (
        <>
          <label>
            MCP endpoint
            <input readOnly value={endpoint} onFocus={(e) => e.target.select()} />
          </label>
          <small>
            Use Streamable HTTP with bearer authentication. Keep this tab open. Closing the project ends
            access.
          </small>
          <button
            className="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link.token)
                copy(true)
              } catch {
                warn('Allow clipboard access to copy the temporary token.')
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Token copied' : 'Copy bearer token'}
          </button>
          <small role="status">{activity}</small>
          <button
            onClick={() => {
              connect(undefined)
              clear()
            }}
          >
            <Unplug />
            Disconnect agent
          </button>
        </>
      )}
      {error && !draft && <small role="alert">{error}</small>}
    </div>
  )
  const review = draft ? (
    <Modal
      title="Review agent edit"
      close={() => {
        if (!busy) clear()
      }}
    >
      <p>{draft.file} · One replacement</p>
      <small>Current text</small>
      <pre>{draft.edit.before}</pre>
      <small>Proposed text</small>
      <pre>{draft.edit.after || '(Delete selection)'}</pre>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy} onClick={() => confirm(draft)}>
        {busy ? 'Checking LaTeX…' : 'Build and apply'}
      </button>
      <button disabled={busy} onClick={clear}>
        Discard proposal
      </button>
    </Modal>
  ) : null
  return { controls, review, enabled: !!link }
}
