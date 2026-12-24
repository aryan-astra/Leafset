import { record, watchProject } from './diagnostics'
import { useEffect, useState, useRef } from 'react'
import { checkpoint, type Project } from './project'
import { persist } from './storage'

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
  }
  async function flush(): Promise<boolean> {
    if (saving.current) return saving.current
    const save = async () => {
      try {
        while (saved.current !== latest.current) {
          const draft = latest.current
          const revision = saved.current.revision + 1
          try {
            await persist({ ...draft, revision })
          } catch (e) {
            // Source takes precedence over a disposable preview if local storage fills up.
            if (!draft.preview || !(e instanceof DOMException) || e.name !== 'QuotaExceededError')
              throw e
            await persist({ ...draft, preview: undefined, revision })
          }
          saved.current = { ...draft, revision }
          if (latest.current === draft) latest.current = saved.current
        }
        report('')
        return true
      } catch (e) {
        record('storage', e, 0, latest.current)
        report((e as Error).message)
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
    const timer = setTimeout(() => void flush(), 350)
    return () => clearTimeout(timer)
  }, [p])
  useEffect(() => {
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
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('beforeunload', before)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [])
  return { p, change, flush, error, latest }
}
