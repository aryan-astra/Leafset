import { useSyncExternalStore } from 'react'
import { demo } from './mode'
import { scope } from './libraryProfile'
import './themes.css'

export const themes = {
  cosmos: 'Cosmos',
  mono: 'Monochrome',
  hanami: 'Hanami',
  aurora: 'Aurora',
  tidal: 'Tidal',
  ember: 'Ember',
}
export type Theme = keyof typeof themes
const key = 'leafsetTheme' + scope
const valid = (id: string | null): id is Theme => !!id && Object.hasOwn(themes, id)
const query = demo ? new URLSearchParams(location.search).get('theme') : null
const saved = localStorage.getItem(key)
let current: Theme = valid(query) ? query : valid(saved) ? saved : 'cosmos'
const listeners = new Set<() => void>()
function apply(theme: Theme) {
  current = theme
  document.documentElement.dataset.theme = theme
  document
    .querySelector('meta[name=theme-color]')
    ?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
  listeners.forEach((listener) => listener())
}
apply(current)
export function choose(theme: Theme) {
  if (valid(query)) {
    const url = new URL(location.href)
    url.searchParams.delete('theme')
    history.replaceState(history.state, '', url)
  }
  localStorage.setItem(key, theme)
  apply(theme)
}
window.addEventListener('storage', (event) => {
  if (event.key === key || event.key === null) apply(valid(event.newValue) ? event.newValue : 'cosmos')
})
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function useTheme() {
  return useSyncExternalStore(subscribe, () => current)
}
