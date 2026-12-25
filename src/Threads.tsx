import { record } from './diagnostics'
import { addUsage, type TokenCounts, type Usage } from './usage'
import { useState, useRef, useEffect } from 'react'
import { MessagesSquare, Plus, ChevronDown, Maximize2, Minimize2, Trash2 } from 'lucide-react'
type Turn = { request: string; answer: string; file: string }
type Thread = {
  pending?: AbortController
  sending?: string
  error?: string
  id: string
  turns: Turn[]
  draft: string
  usage?: Usage
}
const empty = (): Thread => ({ id: crypto.randomUUID(), turns: [], draft: '' })
export function useThreads() {
  const [threads, set] = useState(() => [empty()])
  const [id, activate] = useState(threads[0].id)
  const current = threads.find((t) => t.id === id)!
  const [visible, show] = useState(true)
  const [wide, expand] = useState(false)
  function update(id: string, fn: (t: Thread) => Thread) {
    set((list) => list.map((t) => (t.id === id ? fn(t) : t)))
  }
  const ask = (draft: string) => update(id, (t) => ({ ...t, draft }))
  const reportUsage = (model: string, usage?: TokenCounts) =>
    update(id, (t) => ({ ...t, usage: addUsage(t.usage, model, usage) }))
  const append = (turn: Turn) => {
    update(id, (t) => ({ ...t, draft: '', turns: [...t.turns, turn] }))
    show(true)
  }
  const recent = current.turns
    .slice(-2)
    .map((t) => ({ ...t, request: t.request.slice(0, 480), answer: t.answer.slice(0, 1000) }))
  const change = (to: string) => {
    activate(to)
    show(true)
  }
  function create() {
    const t = empty()
    set((list) => [...list, t])
    change(t.id)
    expand(true)
  }
  const active = useRef(new Map<string, AbortController>())
  useEffect(
    () => () => {
      for (const task of active.current.values()) task.abort()
    },
    [],
  )
  function askQuestion(
    file: string,
    request: string,
    respond: (signal: AbortSignal) => Promise<string>,
  ) {
    if (active.current.has(id)) return
    const task = new AbortController()
    active.current.set(id, task)
    update(id, (t) => ({ ...t, pending: task, sending: request, draft: '', error: undefined }))
    show(true)
    respond(task.signal)
      .then((answer) => {
        if (!task.signal.aborted)
          update(id, (t) => ({ ...t, turns: [...t.turns, { file, request, answer }] }))
      })
      .catch((e) => {
        if (!task.signal.aborted) record('assistant', e)
        if (!task.signal.aborted) update(id, (t) => ({ ...t, error: e.message, draft: request }))
      })
      .finally(() => {
        active.current.delete(id)
        update(id, (t) => ({
          ...t,
          pending: undefined,
          sending: undefined,
          draft: task.signal.aborted ? request : t.draft,
        }))
      })
  }
  function remove() {
    current.pending?.abort()
    const rest = threads.filter((t) => t.id !== id)
    if (!rest.length) rest.push(empty())
    set(rest)
    change(rest[0].id)
  }
  return {
    reportUsage,
    askQuestion,
    threads,
    current,
    ask,
    append,
    recent,
    visible,
    show,
    wide,
    expand,
    change,
    create,
    remove,
  }
}
export type Threads = ReturnType<typeof useThreads>
function MathText({ expression }: { expression: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const block = expression.startsWith('$$') || expression.startsWith('\\[')
  const skip = block || expression.startsWith('\\') ? 2 : 1
  useEffect(() => {
    if (expression.length > 4000) return
    const span = ref.current!
    let live = true
    void Promise.all([import('katex'), import('katex/dist/katex.min.css')])
      .then(([{ default: katex }]) => {
        if (!live) return
        katex.render(expression.slice(skip, -skip), span, {
          displayMode: block,
          throwOnError: true,
          trust: false,
          maxExpand: 350,
          maxSize: 12,
          strict: 'ignore',
        })
      })
      .catch(() => {
        if (live) span.textContent = expression
      })
    return () => {
      live = false
    }
  }, [expression, block, skip])
  return <span ref={ref}>{expression}</span>
}
export function Answer({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$)/g)
        .map((s, i) => (i % 2 ? <MathText key={i} expression={s} /> : s))}
    </>
  )
}
export function ThreadBar({
  chat,
  locked,
  sending,
  onSwitch,
}: {
  chat: Threads
  locked: boolean
  sending?: string
  onSwitch: () => void
}) {
  const { current, visible, show, wide, expand, threads } = chat
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [current.turns, visible, wide, sending])
  return (
    <>
      <div className="threadBar row">
        <MessagesSquare />
        <select
          aria-label="Conversation"
          disabled={locked}
          value={current.id}
          onChange={(e) => {
            onSwitch()
            chat.change(e.target.value)
          }}
        >
          {threads.map((t, i) => (
            <option key={t.id} value={t.id}>
              {(t.pending ? '… ' : '') + (t.turns[0]?.request.slice(0, 52) || 'Chat ' + (i + 1))}
            </option>
          ))}
        </select>
        <button
          title="New conversation"
          aria-label="New conversation"
          disabled={locked}
          onClick={() => {
            onSwitch()
            chat.create()
          }}
        >
          <Plus />
        </button>
        <span className="fill" />
        {current.turns.length > 0 && (
          <button
            title="Remove conversation"
            aria-label="Remove conversation"
            disabled={locked}
            onClick={() => {
              onSwitch()
              chat.remove()
            }}
          >
            <Trash2 />
          </button>
        )}
        <button
          className="wide"
          title={wide ? 'Dock chat' : 'Expand chat'}
          aria-label={wide ? 'Dock chat' : 'Expand chat'}
          onClick={() => {
            expand(!wide)
            show(true)
          }}
        >
          {wide ? <Minimize2 /> : <Maximize2 />}
        </button>
        {!!current.turns.length && (
          <button
            title={visible ? 'Hide conversation' : 'Show conversation'}
            aria-label={visible ? 'Hide conversation' : 'Show conversation'}
            aria-expanded={visible}
            onClick={() => {
              show(!visible)
              expand(false)
            }}
          >
            <ChevronDown />
          </button>
        )}
      </div>
      {((visible && !!current.turns.length) || sending) && (
        <div className="turns" ref={log} role="log">
          {visible &&
            current.turns.map((t, i) => (
              <div key={i}>
                <div className="bubble">{t.request}</div>
                <div className="answer">
                  <Answer text={t.answer} />
                </div>
              </div>
            ))}
          {sending && <div className="bubble">{sending}</div>}
        </div>
      )}
    </>
  )
}
