import { useState, useSyncExternalStore } from 'react'
import type { Session } from './main'
import { demo } from './mode'
import { storedPortrait } from './portraitSeeds'

const scope = demo ? 'leafset.demoPortrait' : 'leafset.portrait'
function localSeed() {
  const stored = localStorage.getItem(scope)
  if (stored !== null) return Number(stored) >>> 0
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]
  localStorage.setItem(scope, String(seed))
  return seed
}
function subscribe(update: () => void) {
  window.addEventListener('storage', update)
  window.addEventListener('leafset:portrait', update)
  return () => {
    window.removeEventListener('storage', update)
    window.removeEventListener('leafset:portrait', update)
  }
}

// Keep the picker, sidebar and other tabs in sync without rerendering the editor.
export function usePortrait(session: Session) {
  const [salt] = useState(localSeed)
  const profile = session.status === 'connected' ? session.avatarSeed : undefined
  const original = (salt ^ (profile ?? 0)) >>> 0
  const key = scope + '.' + (profile === undefined ? 'local' : original.toString(36))
  const seed = useSyncExternalStore(subscribe, () =>
    storedPortrait(Number(localStorage.getItem(key) ?? original)),
  )
  function choose(next: number) {
    if (next === original) localStorage.removeItem(key)
    else localStorage.setItem(key, String(next))
    window.dispatchEvent(new Event('leafset:portrait'))
  }
  return { original, seed, choose }
}
