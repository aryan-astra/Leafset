import { Settings } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Account } from './main'
import { demo } from './mode'
import { Portrait } from './Portrait'

function localSeed() {
  const key = demo ? 'leafset.demoPortrait' : 'leafset.portrait'
  if (!localStorage.getItem(key))
    localStorage.setItem(key, String(crypto.getRandomValues(new Uint32Array(1))[0]))
  return Number(localStorage.getItem(key))
}

export function AccountButton({ account }: { account: Account }) {
  const online = account.session.status === 'connected'
  const [salt] = useState(localSeed)
  return (
    <button
      className="accountButton"
      aria-label="Settings"
      title="Account and settings"
      onClick={account.settings}
    >
      <Portrait seed={(salt ^ (online ? (account.session.avatarSeed ?? 0) : 0)) >>> 0} />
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
