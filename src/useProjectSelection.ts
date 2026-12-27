import { useEffect, useRef, useState } from 'react'
import type { ProjectSummary } from './librarySchema'

export function useProjectSelection(shown: ProjectSummary[], busy: boolean) {
  const [ids, setIds] = useState<Set<string> | null>(null)
  const anchor = useRef('')
  const items = shown.filter((p) => ids?.has(p.id))
  const all = items.length > 0 && items.length === shown.length
  function reset() {
    anchor.current = ''
    setIds(null)
  }
  function toggle(id: string, shift: boolean) {
    if (busy) return
    const prev = shown.findIndex((p) => p.id === anchor.current)
    const next = new Set(ids)
    if (shift && prev >= 0) {
      const end = shown.findIndex((p) => p.id === id)
      for (const p of shown.slice(Math.min(prev, end), Math.max(prev, end) + 1)) next.add(p.id)
    } else {
      if (next.has(id)) next.delete(id)
      else next.add(id)
      anchor.current = id
    }
    setIds(next.size ? next : null)
  }
  function selectAll(clear = false) {
    anchor.current = ''
    setIds(clear || !shown.length ? null : new Set(shown.map((p) => p.id)))
  }
  useEffect(() => {
    if (!ids || busy) return
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        document.querySelector('dialog[open],:popover-open') ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
      )
        return
      if (e.key === 'Escape') reset()
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        selectAll()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [ids, busy, shown])
  return {
    active: items.length > 0,
    items,
    all,
    has: (id: string) => !!ids?.has(id),
    reset,
    toggle,
    selectAll,
  }
}
