import { ProjectTransfer } from './ProjectTransfer'
import { useState, useLayoutEffect, useRef, useEffect, type RefObject } from 'react'
import type { EditorView } from '@codemirror/view'
import { createPortal } from 'react-dom'
import { Users, MessageSquareText, Copy, Check } from 'lucide-react'
import type { WritingRoom, Note } from './WritingRoom'
import { Modal } from './Library'
import { type Project } from './project'
type Props = {
  project: Project
  latest: RefObject<Project>
  active: string
  change: (p: Partial<Project>, why?: string) => void
  open: (name: string, line?: number) => void
  view: RefObject<EditorView | null>
}
type Connection = { link: WritingRoom; path: string }
export function Collaboration({ project, latest, active, change, open, view }: Props) {
  const disposed = useRef(false)
  const current = useRef<Connection | null>(null)
  const [dialog, show] = useState<'Collaborate' | 'Comments' | 'Send project copy' | ''>('')
  const [mode, set] = useState<'host' | 'guest' | ''>('')
  const [code, output] = useState(''),
    [input, enter] = useState(''),
    [status, say] = useState('')
  const [alias, name] = useState(''),
    [body, write] = useState('')
  const [peers, count] = useState(0),
    [busy, wait] = useState(false)
  const [copied, copy] = useState(false)
  const all = project.comments ?? {}
  const notes = Object.hasOwn(all, active) ? all[active] : []
  function end() {
    current.current?.link.close()
    current.current = null
    count(0)
    output('')
    enter('')
    say('')
    set('')
    copy(false)
  }
  useEffect(
    () => () => {
      disposed.current = true
      current.current?.link.close()
      current.current = null
    },
    [],
  )
  useLayoutEffect(() => {
    const room = current.current
    if (!room) return
    const text = project.files[room.path]
    if (typeof text === 'string') {
      if (project.files === latest.current.files) room.link.put(text)
    } else if (room.link.hosting || peers) {
      end()
      say('Sharing ended because the file was removed or renamed.')
    }
  }, [project.files])
  function start(host: boolean, Room: typeof WritingRoom) {
    const path = host ? active : 'shared-' + crypto.randomUUID().slice(0, 8) + '.tex'
    const link = new Room(
      host,
      (text, comments, first) => {
        if (current.current?.link !== link) return
        const p = latest.current
        if (first && Object.hasOwn(p.files, path)) {
          end()
          say('Filename conflict. Try a new invitation.')
          return
        }
        const patch: Partial<Project> = { comments: { ...p.comments, [path]: comments } }
        if (text !== p.files[path]) patch.files = { ...p.files, [path]: text }
        change(patch, first ? 'Before joining session' : undefined)
        if (first) {
          open(path)
          show('')
        }
      },
      (n, message) => {
        if (current.current?.link !== link) return
        count(n)
        say(message)
        if (message.startsWith('A peer')) show('Collaborate')
      },
    )
    current.current = { link, path }
    if (host) {
      link.put(String(latest.current.files[path]))
      for (const n of latest.current.comments?.[path] || []) link.comment(n)
    }
    set(host ? 'host' : 'guest')
    return link
  }
  async function pair(host: boolean) {
    wait(true)
    say('')
    copy(false)
    try {
      const { WritingRoom } = await import('./WritingRoom')
      if (disposed.current) return
      const link = current.current?.link || start(host, WritingRoom)
      const next = await link.pair(host ? undefined : input)
      if (current.current?.link === link) {
        output(next)
        enter('')
      }
    } catch {
      end()
      say('Unable to pair. Check the invitation and try again.')
    } finally {
      wait(false)
    }
  }
  async function approve() {
    try {
      await current.current!.link.approve(input)
      output('')
      enter('')
      say('Connecting…')
    } catch {
      say('Check the reply code for this invitation.')
    }
  }
  function comment() {
    const selection = view.current?.state.selection.main
    if (!body.trim() || !selection || !view.current) return
    const note = {
      id: crypto.randomUUID(),
      body: body.trim(),
      author: alias.trim() || 'Editor',
      line: view.current.state.doc.lineAt(selection.from).number,
      quote: view.current.state.sliceDoc(selection.from, selection.to).slice(0, 200),
    }
    change({ comments: { ...all, [active]: [...notes, note] } })
    if (current.current?.path === active) current.current.link.comment(note)
    write('')
  }
  function resolve(id: string) {
    change({ comments: { ...all, [active]: notes.filter((n) => n.id !== id) } })
    if (current.current?.path === active) current.current.link.resolve(id)
  }
  return (
    <>
      <button aria-label="Comments" title="Comments" className="talk" onClick={() => show('Comments')}>
        <MessageSquareText />
        {!!notes.length && <small>{notes.length}</small>}
      </button>
      <button
        aria-label="Collaborate"
        title="Collaborate"
        className={'talk' + (peers ? ' linked' : '')}
        onClick={() => show('Collaborate')}
      >
        <Users />
        {!!peers && <small>{peers}</small>}
      </button>
      {dialog &&
        createPortal(
          <Modal title={dialog} close={() => show('')}>
            {dialog === 'Send project copy' ? (
              <ProjectTransfer project={project} />
            ) : dialog === 'Comments' ? (
              <>
                <p>{active} · Select a passage or place the cursor to anchor a comment.</p>
                <label>
                  Display name
                  <input
                    maxLength={48}
                    placeholder="Editor"
                    value={alias}
                    onChange={(e) => name(e.target.value)}
                  />
                </label>
                <textarea
                  rows={3}
                  aria-label="Comment"
                  placeholder="Add a comment…"
                  value={body}
                  maxLength={1800}
                  onChange={(e) => write(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={!body.trim() || !view.current || notes.length >= 500}
                  onClick={comment}
                >
                  Add comment
                </button>
                {notes.map((n) => (
                  <div className="record" key={n.id}>
                    <div className="row">
                      <strong>{n.author}</strong>
                      <button
                        onClick={() => {
                          show('')
                          open(active, n.line)
                        }}
                      >
                        Line {n.line}
                      </button>
                      <span className="fill" />
                      <button onClick={() => resolve(n.id)}>
                        <Check />
                        Resolve
                      </button>
                    </div>
                    {n.quote && <small>{n.quote}</small>}
                    <p>{n.body}</p>
                  </div>
                ))}
              </>
            ) : (
              <>
                <p>
                  Pair directly with a trusted editor on the same network. Only the shared text file and
                  its comments sync. Both browsers keep a copy. Pairing codes contain network details.
                </p>
                {status && <strong role="status">{status}</strong>}
                {mode && (
                  <small>
                    {current.current?.path} · {peers} connected
                  </small>
                )}
                {(!mode || mode === 'host') && !code && (
                  <button
                    className="primary"
                    disabled={
                      busy ||
                      typeof project.files[active] !== 'string' ||
                      String(project.files[active]).length > 450000
                    }
                    onClick={() => pair(true)}
                  >
                    {busy ? 'Preparing…' : mode ? 'Invite another editor' : 'Invite to ' + active}
                  </button>
                )}
                {code && (
                  <>
                    <label>
                      {mode === 'host' ? 'Invitation code' : 'Reply code'}
                      <textarea rows={3} readOnly value={code} onFocus={(e) => e.target.select()} />
                    </label>
                    <button
                      className="outline"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(code)
                          copy(true)
                        } catch {
                          say('Select the code and copy it manually.')
                        }
                      }}
                    >
                      <Copy />
                      {copied ? 'Copied' : 'Copy code'}
                    </button>
                    <small>
                      {mode === 'host'
                        ? 'Send this invitation privately. Paste the reply below to start sharing.'
                        : 'Send this reply to the host for approval. The incoming file opens as a separate copy in this project.'}
                    </small>
                  </>
                )}
                {!mode && (
                  <>
                    <button className="outline" onClick={() => show('Send project copy')}>
                      Send project copy
                    </button>
                    <hr />
                  </>
                )}
                {(!mode || (mode === 'host' && code)) && (
                  <>
                    <label>
                      {mode ? 'Paste reply' : 'Join a session'}
                      <textarea
                        rows={3}
                        value={input}
                        placeholder={mode ? 'Reply code' : 'Paste an invitation code'}
                        maxLength={32000}
                        onChange={(e) => enter(e.target.value)}
                      />
                    </label>
                    <button
                      className="outline"
                      disabled={!input.trim() || busy}
                      onClick={() => (mode ? approve() : pair(false))}
                    >
                      {mode ? 'Approve sharing' : 'Join as a new file'}
                    </button>
                  </>
                )}
                {mode && (
                  <button disabled={busy} onClick={end}>
                    End session
                  </button>
                )}
              </>
            )}
          </Modal>,
          document.body,
        )}
    </>
  )
}
