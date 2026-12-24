import { useEffect, useRef, useState } from 'react'
import { Copy, Check, Send, Download } from 'lucide-react'
import { Transfer } from './Transfer'
import { compress, importCopy } from './copies'
import type { Project } from './project'
const invite = 'Leafset-ZIP-1:',
  reply = 'Leafset-reply-1:'
export function ProjectTransfer({
  project,
  reload,
}: {
  project?: Project
  reload?: () => Promise<void>
}) {
  const [code, output] = useState(''),
    [input, enter] = useState(''),
    [copied, copy] = useState(false)
  const [percent, progress] = useState(-1),
    [busy, wait] = useState(false)
  const [error, warn] = useState(''),
    [status, say] = useState('')
  const [incoming, receive] = useState<Uint8Array>()
  const current = useRef<Transfer | null>(null)
  const disposed = useRef(false)
  useEffect(
    () => () => {
      disposed.current = true
      current.current?.close()
    },
    [],
  )
  function stop() {
    current.current?.close()
    current.current = null
    warn('Unable to connect. Check the code and network, then create a new invitation.')
    output('')
    enter('')
    progress(-1)
    say('')
    wait(false)
  }
  async function start() {
    wait(true)
    warn('')
    copy(false)
    const prefix = project ? reply : invite
    const value = input.trim()
    try {
      if ((!project || code) && !value.startsWith(prefix)) throw Error()
      if (code && project) {
        await current.current!.approve(value.slice(prefix.length))
        output('')
        enter('')
        say('Connecting…')
        return
      }
      const data = project ? await compress(project) : undefined
      if (disposed.current) return
      const session = new Transfer(
        data,
        (n) => {
          progress(n)
          output('')
          say('')
        },
        (bytes) => {
          progress(-1)
          say(bytes ? 'Project received. Save it as a new project to open it.' : 'Project delivered.')
          receive(bytes)
          wait(false)
        },
        stop,
      )
      current.current = session
      const text = await session.pair(project ? undefined : value.slice(prefix.length))
      if (current.current !== session) return
      output((project ? invite : reply) + text)
      enter('')
    } catch (e) {
      stop()
      if ((e as Error).message && !(e instanceof DOMException)) warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function save() {
    if (!incoming) return
    wait(true)
    try {
      const name = await importCopy(incoming, 'Shared.zip')
      receive(undefined)
      say('Added ' + name + ' to Projects.')
      await reload?.()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="connectStack">
      <p>
        {project
          ? 'Send all ' +
            Object.keys(project.files).length +
            ' files and build settings from ' +
            project.name +
            '. Comments, chat and history stay here.'
          : 'Ask the sender to open Collaborate and choose Send project copy. This creates an independent copy.'}
      </p>
      <small>
        Use a private channel with someone you trust on the same network. Codes contain network details.
        Keep both dialogs open until delivery.
      </small>
      {code && (
        <>
          <label>
            {project ? 'Project invitation' : 'Project reply'}
            <textarea rows={2} readOnly value={code} onFocus={(e) => e.target.select()} />
          </label>
          <button
            className="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code)
                copy(true)
              } catch {
                warn('Select the code and copy it manually.')
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy code'}
          </button>
          <small>
            {project
              ? 'The recipient can paste this under Import → Receive project. Paste their reply below to approve the transfer.'
              : 'Send this reply privately to the sender for approval.'}
          </small>
        </>
      )}
      {percent < 0 && !status && (project || !code) && (
        <>
          {(!project || code) && (
            <label>
              {project ? 'Paste project reply' : 'Paste project invitation'}
              <textarea
                maxLength={32100}
                rows={2}
                value={input}
                onChange={(e) => enter(e.target.value)}
              />
            </label>
          )}
          <button
            className="primary"
            disabled={busy || ((!project || !!code) && !input.trim())}
            onClick={start}
          >
            <Send />
            {busy
              ? 'Preparing…'
              : project
                ? code
                  ? 'Approve and send'
                  : 'Create invitation'
                : 'Create reply'}
          </button>
        </>
      )}
      {percent >= 0 && (
        <>
          <progress style={{ width: '100%' }} max={100} value={percent} aria-label="Project transfer" />
          <small role="status">
            {project ? 'Sending' : 'Receiving'} · {percent}%
          </small>
        </>
      )}
      {status && <p role="status">{status}</p>}
      {incoming && (
        <button className="primary" disabled={busy} onClick={save}>
          <Download />
          Save as new project
        </button>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
