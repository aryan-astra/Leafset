import { Settings } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Account } from './main'
import { demo } from './mode'

const skies = [
  ['#e9b392', '#e17b56', '#843f49', '#382539'],
  ['#c6dbea', '#7d9dbc', '#425877', '#192846'],
  ['#f3d8a6', '#b1ad84', '#527471', '#223f49'],
  ['#e2cce6', '#b598c0', '#745f84', '#392d48'],
  ['#efbb87', '#d99046', '#94512c', '#432929'],
]
function localSeed() {
  const key = demo ? 'leafset.demoPortrait' : 'leafset.portrait'
  if (!localStorage.getItem(key))
    localStorage.setItem(key, String(crypto.getRandomValues(new Uint32Array(1))[0]))
  return Number(localStorage.getItem(key))
}

function Portrait({ profile = 0 }: { profile?: number }) {
  const [salt] = useState(localSeed)
  const seed = (salt ^ profile) >>> 0
  const [sky, haze, ridge, land] = skies[seed % skies.length]
  const sun = 12 + ((seed >>> 4) % 24)
  const hill = 12 + ((seed >>> 12) % 26)
  const valley = 12 + ((seed >>> 18) % 26)
  return (
    <span className="avatar" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill={sky}>
        <rect width="48" height="48" />
        <circle cx={sun} cy={12 + ((seed >>> 24) % 10)} r={6 + (seed % 4)} fill="#fffae2" />
        <path d={`M0 23 Q12 ${hill} 26 24 T48 19 V48 H0 Z`} fill={haze} />
        <path d={`M0 30 Q${valley} 34 48 ${hill} V48 H0Z`} fill={ridge} />
        <path d={`M0 ${valley + 9} Q16 28 48 43 V48 H0Z`} fill={land} />
      </svg>
    </span>
  )
}
export function AccountButton({ account }: { account: Account }) {
  const online = account.session.status === 'connected'
  return (
    <button
      className="accountButton"
      aria-label="Settings"
      title="Account and settings"
      onClick={account.settings}
    >
      <Portrait profile={online ? account.session.avatarSeed : undefined} />
      <span className="identity">{demo ? 'Developer' : online ? 'ChatGPT' : 'Local profile'}</span>
      <Settings />
    </button>
  )
}
const limit = (n: number) => Math.max(176, Math.min(336, Math.round(n)))
export function RailHandle() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, resize] = useState(() => limit(Number(localStorage.navWidth) || 200))
  useLayoutEffect(() => {
    const root = ref.current!.closest<HTMLElement>('.screen')!
    root.style.setProperty('--nav-width', width + 'px')
    localStorage.navWidth = String(width)
  }, [width])
  return (
    <div
      ref={ref}
      className="railHandle"
      role="separator"
      aria-label="Navigation width"
      aria-orientation="vertical"
      aria-valuemin={176}
      aria-valuemax={336}
      aria-valuenow={width}
      title="Resize sidebar · Double-click to reset"
      tabIndex={0}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(limit(e.clientX))
      }}
      onDoubleClick={() => resize(200)}
      onKeyDown={(e) => {
        const keys: Record<string, number> = {
          ArrowLeft: width - 8,
          ArrowRight: width + 8,
          Home: 176,
          End: 336,
          Enter: 200,
        }
        if (Object.hasOwn(keys, e.key)) {
          e.preventDefault()
          resize(limit(keys[e.key]))
        }
      }}
    />
  )
}
