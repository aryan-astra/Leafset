import { useRef, useState } from 'react'
import { ChevronDown, Shuffle } from 'lucide-react'
import { Portrait } from './Portrait'
import { portraitName, portraitOptions } from './portraitSeeds'
import { usePortrait } from './usePortrait'
import { demo } from './mode'
import type { Session } from './main'

export function PortraitPicker({ session }: { session: Session }) {
  const profile = !demo && session.status === 'connected' ? session.identity : undefined
  const { seed, original, choose } = usePortrait(session)
  const [options, show] = useState<number[]>()
  const recent = useRef<number[]>([])
  const trigger = useRef<HTMLButtonElement>(null)
  function refresh(current?: number) {
    recent.current = portraitOptions(current, recent.current)
    show(recent.current)
  }
  function apply(next: number) {
    choose(next)
    show(undefined)
    trigger.current?.focus({ preventScroll: true })
  }
  return (
    <div className="portraitPicker">
      <button
        ref={trigger}
        type="button"
        className="portraitToggle"
        aria-label="Change profile picture"
        aria-expanded={!!options}
        onClick={() => (options ? show(undefined) : refresh(seed))}
      >
        <Portrait seed={seed} />
        <span className="fill">
          {profile?.name || profile?.email || 'Profile picture'}
          <small aria-live="polite">
            {profile?.name && profile.email ? profile.email : portraitName(seed)}
          </small>
        </span>
        <span>{options ? 'Done' : 'Change'}</span>
        <ChevronDown />
      </button>
      {options && (
        <div className="portraitChoices">
          <div role="group" aria-label="Profile pictures" className="portraitGrid">
            {options.map((option) => (
              <button
                type="button"
                key={option}
                aria-label={portraitName(option)}
                title={portraitName(option)}
                aria-pressed={seed === option}
                onClick={() => apply(option)}
              >
                <Portrait seed={option} />
              </button>
            ))}
          </div>
          <div className="row">
            {seed !== original && (
              <button type="button" onClick={() => apply(original)}>
                Restore original
              </button>
            )}
            <span className="fill" />
            <button type="button" onClick={() => refresh()}>
              <Shuffle />
              Shuffle
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
