import { useBackupStatus } from './backgroundBackup'
import { Donate } from './Support'
import { Settings } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Account } from './main'
import { demo } from './mode'
import { Portrait } from './Portrait'
import { usePortrait } from './usePortrait'

export function AccountButton({ account }: { account: Account }) {
  const online = account.displayProfile.status === 'connected'
  const profile = online && !demo ? account.displayProfile.identity : undefined
  const label = demo
    ? 'Developer'
    : profile?.name || profile?.email || (online ? 'My account' : 'Local profile')
  const { seed } = usePortrait(account.displayProfile)
  const { plan, connected, error, running } = useBackupStatus()
  const state = plan
    ? running
      ? 'Backing up…'
      : error || plan.error
        ? 'Backup failed'
        : !connected
          ? 'Reconnect storage'
          : plan.lastSaved
            ? 'Backed up ' +
              new Date(plan.lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Backup on'
    : ''
  return (
    <div className="profileLine">
      <button
        className="accountButton"
        aria-label="Settings"
        title={label + ' · Settings'}
        onClick={account.settings}
      >
        <Portrait seed={seed} />
        <span className="identity">
          {label}
          {!state && profile?.name && profile.email && <small>{profile.email}</small>}
          {state && (
            <small role="status" title={state}>
              {state}
            </small>
          )}
        </span>
        <Settings />
      </button>
      <Donate compact />
    </div>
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
