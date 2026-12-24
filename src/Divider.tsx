import { useLayoutEffect, useRef, useState } from 'react'

const bound = (percent: number) => Math.max(34, Math.min(66, Math.round(percent)))
export function Divider() {
  const [portion, set] = useState(() => bound(Number(localStorage.sourceWidth) || 49))
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panes = ref.current!.closest<HTMLElement>('.studio')!
    panes.style.setProperty('--portion', String(portion))
    localStorage.sourceWidth = String(portion)
  }, [portion])
  return (
    <div
      ref={ref}
      className="divider"
      role="separator"
      tabIndex={0}
      aria-label="Source width"
      aria-orientation="vertical"
      aria-valuemin={34}
      aria-valuemax={66}
      aria-valuenow={portion}
      title="Drag to resize. Double-click to reset."
      onDoubleClick={() => set(49)}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        const el = e.currentTarget
        if (!el.hasPointerCapture(e.pointerId)) return
        const left = el.previousElementSibling!.getBoundingClientRect().left
        const right = el.nextElementSibling!.getBoundingClientRect().right
        set(bound((100 * (e.clientX - left)) / (right - left)))
      }}
      onKeyDown={(e) => {
        const keys: Record<string, number> = {
          ArrowLeft: portion - 2,
          ArrowRight: portion + 2,
          Home: 34,
          End: 66,
          Enter: 49,
        }
        if (Object.hasOwn(keys, e.key)) {
          e.preventDefault()
          set(bound(keys[e.key]))
        }
      }}
    />
  )
}
