import { record, watchProject } from './diagnostics'
import { useEffect, useState, useRef } from 'react'
import { checkpoint, type Project } from './project'
import { persist, registerProjectFlush } from './storage'

export function useProject(initial: Project) {
  const [p, render] = useState(initial)
  const latest = useRef(initial)
  useEffect(() => {
    watchProject(p)
  }, [p])
  useEffect(() => {
    record('project', undefined, 0, initial)
    return () => watchProject()
  }, [initial.id])
  const [error, report] = useState('')
  const saved = useRef(initial)
  const saving = useRef<Promise<boolean> | null>(null)
  const lastCheckpoint = useRef(0)
  const deadline = useRef<number | undefined>(undefined)
  function change(delta: Partial<Project>, why?: string) {
    const previous = latest.current
    const date = Date.now()
    if (!why && delta.files && date - lastCheckpoint.current > 90000) why = 'Before editing'
    if (why) lastCheckpoint.current = date
    const next = {
      ...previous,
      preview: delta.files || delta.engine || delta.main ? undefined : previous.preview,
      ...delta,
      updated: date,
      history: why ? checkpoint(previous, why) : previous.history,
    }
    latest.current = next
    render(next)
    // A continuous stream of keystrokes must not postpone the first save indefinitely.
    if (document.hidden) void flush()
    else deadline.current ??= window.setTimeout(() => void flush(), 2000)
  }
  async function flush(): Promise<boolean> {
    clearTimeout(deadline.current)
    deadline.current = undefined
    while (saving.current) {
      if (!(await saving.current)) return false
    }
    if (saved.current === latest.current) return true
    const save = async () => {
      try {
        while (saved.current !== latest.current) {
          const draft = latest.current
          const revision = saved.current.revision + 1
          await persist({ ...draft, revision })
          saved.current = { ...draft, revision }
          if (latest.current === draft) latest.current = saved.current
        }
        report('')
        return true
      } catch (e) {
        record('storage', e, 0, latest.current)
        report(
          e instanceof Error && e.name === 'QuotaExceededError'
            ? 'Storage is full. Save a ZIP before closing, then free up space and retry.'
            : e instanceof Error && e.message
              ? e.message
              : 'Could not save locally. Save a ZIP before closing.',
        )
        return false
      }
    }
    const task = save()
    saving.current = task
    try {
      return await task
    } finally {
      saving.current = null
    }
  }
  useEffect(() => {
    if (saved.current === latest.current) return
    const timer = setTimeout(() => void flush(), 350)
    return () => clearTimeout(timer)
  }, [p])
  useEffect(() => {
    const unregister = registerProjectFlush(flush)
    function leaving() {
      void flush()
    }
    function hidden() {
      if (document.hidden) void flush()
    }
    function before(e: BeforeUnloadEvent) {
      if (saved.current !== latest.current) {
        void flush()
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', before)
    window.addEventListener('pagehide', leaving)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      unregister()
      clearTimeout(deadline.current)
      window.removeEventListener('beforeunload', before)
      window.removeEventListener('pagehide', leaving)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [])
  return { p, change, flush, error, latest }
}
