import { Check, ChevronDown, Palette } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { demo } from './mode'
import './themes.css'

const themes = {
  cosmos: 'Cosmos',
  mono: 'Monochrome',
  hanami: 'Hanami',
  aurora: 'Aurora',
  tidal: 'Tidal',
  ember: 'Ember',
}
type Theme = keyof typeof themes
const key = 'leafsetTheme'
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
function choose(theme: Theme) {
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
export function ThemePicker() {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <div className="themePicker">
      <button
        type="button"
        className="setting"
        aria-label="Theme"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Palette />
        <span className="fill">Theme</span>
        <i aria-hidden="true" />
        <small>{themes[theme]}</small>
        <ChevronDown />
      </button>
      {open && (
        <div className="themeGrid" role="group" aria-label="Choose theme">
          {Object.entries(themes).map(([id, name]) => (
            <button
              type="button"
              key={id}
              data-palette={id}
              aria-pressed={theme === id}
              onClick={() => choose(id as Theme)}
            >
              <span className="themeSample" aria-hidden="true">
                <i />
                <i />
                <i />
                {theme === id && <Check />}
              </span>
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
