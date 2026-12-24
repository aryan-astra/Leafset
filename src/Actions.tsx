import { useId, useRef, useEffect, useState, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'

type Action = { name: string; icon: ReactNode; run: () => void; danger?: boolean }

// A top-layer popover avoids clipping by the file list or document shelf.
export function Actions({ label, items }: { label: string; items: (Action | false)[] }) {
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const dismiss = (e: Event) => {
      if (e.target instanceof Element && menu.current?.contains(e.target)) return
      menu.current?.hidePopover()
    }
    window.addEventListener('resize', dismiss)
    document.addEventListener('scroll', dismiss, true)
    return () => {
      window.removeEventListener('resize', dismiss)
      document.removeEventListener('scroll', dismiss, true)
    }
  }, [open])
  function place(el: HTMLDivElement) {
    const box = trigger.current!.getBoundingClientRect()
    const below = innerHeight - box.bottom - 10
    const y = below < el.offsetHeight && box.top > below ? box.top - 6 - el.offsetHeight : box.bottom + 6
    el.style.transformOrigin =
      (box.right < el.offsetWidth ? 'left ' : 'right ') + (y < box.top ? 'bottom' : 'top')
    el.style.top = Math.max(6, Math.min(y, innerHeight - el.offsetHeight - 6)) + 'px'
    el.style.left =
      Math.max(6, Math.min(innerWidth - el.offsetWidth - 6, box.right - el.offsetWidth)) + 'px'
  }
  function focusAt(n: number) {
    const rows = menu.current!.querySelectorAll('button')
    rows[(n + rows.length) % rows.length]?.focus({ preventScroll: true })
  }
  return (
    <>
      <button
        type="button"
        className="more"
        ref={trigger}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        popoverTarget={id}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            menu.current!.showPopover()
            place(menu.current!)
            focusAt(e.key === 'ArrowUp' ? -1 : 0)
          }
        }}
      >
        <MoreHorizontal />
      </button>
      <div
        className="actionMenu"
        id={id}
        ref={menu}
        popover="auto"
        role="menu"
        aria-label={label}
        onToggle={(e) => {
          const el = e.currentTarget
          setOpen(el.matches(':popover-open'))
          if (!el.matches(':popover-open')) return
          place(el)
          if (!el.contains(document.activeElement)) focusAt(0)
        }}
        onKeyDown={(e) => {
          const el = e.currentTarget
          const rows = Array.from(el.querySelectorAll('button'))
          const i = rows.indexOf(document.activeElement as HTMLButtonElement)
          const positions: Record<string, number> = {
            ArrowDown: i + 1,
            ArrowUp: i - 1,
            Home: 0,
            End: -1,
          }
          if (Object.hasOwn(positions, e.key)) {
            e.preventDefault()
            focusAt(positions[e.key])
          } else if (e.key === 'Escape' || e.key === 'Tab') {
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
            }
            el.hidePopover()
            trigger.current?.focus()
          } else if (e.key.length === 1 && e.key !== ' ') {
            const next = rows.findIndex((b) => b.innerText.toLowerCase().startsWith(e.key.toLowerCase()))
            if (next >= 0) focusAt(next)
          }
        }}
      >
        {items.map(
          (a) =>
            a && (
              <button
                type="button"
                key={a.name}
                role="menuitem"
                className={a.danger ? 'danger' : ''}
                tabIndex={-1}
                onClick={() => {
                  menu.current!.hidePopover()
                  a.run()
                }}
              >
                {a.icon}
                {a.name}
              </button>
            ),
        )}
      </div>
    </>
  )
}
