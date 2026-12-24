import { LivePanel, type Live } from './LivePanel'
import { useState, type RefObject } from 'react'
import type { EditorView } from '@codemirror/view'
import { createPortal } from 'react-dom'
import { Users, MessageSquareText, Check } from 'lucide-react'
import type { Note } from './project'
import { Modal } from './Library'
import { type Project } from './project'
type Props = {
  dialog: 'Collaborate' | 'Comments' | ''
  show: (dialog: Props['dialog']) => void
  project: Project
  live: Live
  active: string
  change: (p: Partial<Project>, why?: string) => void
  open: (name: string, line?: number) => void
  view: RefObject<EditorView | null>
}
export function Collaboration({ project, live, active, change, open, view, dialog, show }: Props) {
  const [alias, name] = useState(''),
    [body, write] = useState('')
  const peers = live.room.online.length
  const all = project.comments ?? {}
  const notes = Object.hasOwn(all, active) ? all[active] : []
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
    write('')
  }
  function resolve(id: string) {
    change({ comments: { ...all, [active]: notes.filter((n) => n.id !== id) } })
  }
  return (
    <>
      <button aria-label="Comments" title="Comments" className="talk" onClick={() => show('Comments')}>
        <MessageSquareText />
        {!!notes.length && <small>{notes.length}</small>}
      </button>
      <button
        aria-label="Collaborate"
        title={
          peers
            ? live.room.waiting
              ? 'Syncing…'
              : peers + ' connected · Synced'
            : project.shared
              ? 'Shared project · Reconnect'
              : 'Collaborate'
        }
        className={'talk' + (peers ? ' linked' : '')}
        onClick={() => show('Collaborate')}
      >
        <Users />
        {!!peers && <small>{peers}</small>}
      </button>
      {dialog &&
        createPortal(
          <Modal title={dialog} close={() => show('')}>
            {dialog === 'Comments' ? (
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
                <LivePanel live={live} current={project} change={change} close={() => show('')} />
              </>
            )}
          </Modal>,
          document.body,
        )}
    </>
  )
}
