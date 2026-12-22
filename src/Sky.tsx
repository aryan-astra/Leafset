import { useEffect, useRef } from 'react'

// Project a curled typeset sheet onto a fixed character grid. A preformatted
// text node keeps every mark aligned without a full-screen drawing surface.
function page(turn: number) {
  const rows = []
  const palette = ' .:;-~=+*#%'
  for (let y = 0; y < 25; y++) {
    let row = ''
    for (let x = 0; x < 76; x++) {
      const u = (x - 3 - y * 0.5) / 56
      const angle = 6 * u + turn - 0.95
      const fold = Math.cos(angle)
      const v = (y - 6 + 3.8 * Math.sin(angle) + 1.3 * u) / (11 - 2.8 * fold)
      const edge = Math.min(u, v, 1 - u, 1 - v)
      if (edge < 0) {
        row += ' '
        continue
      }
      const shade = 0.51 - 0.38 * fold - 0.11 * Math.cos(v * 4 + 2 * u)
      const value = 1 + Math.round(8 * shade)
      row += edge < 0.025 ? '.' : palette[value]
    }
    rows.push(row)
  }
  return rows.join('\n')
}
const still = page(0)
export function Sky({ busy }: { busy: boolean }) {
  const ref = useRef<HTMLPreElement>(null)
  useEffect(() => {
    const sheet = ref.current!
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let x = 0,
      y = 0,
      timer = 0
    const paint = () => {
      clearInterval(timer)
      sheet.textContent = still
      sheet.style.removeProperty('transform')
      if (busy && !reduce.matches)
        timer = window.setInterval(() => {
          sheet.textContent = page(Math.sin(performance.now() / 800) * 0.58)
        }, 100)
    }
    function move(e: PointerEvent) {
      if (reduce.matches || e.pointerType !== 'mouse') return
      x = Math.round((e.clientX / innerWidth - 0.5) * 8)
      y = Math.round((e.clientY / innerHeight - 0.5) * 6)
      sheet.style.transform = 'translate(' + x + 'px,' + y + 'px)'
    }
    const reset = () => sheet.style.removeProperty('transform')
    paint()
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', reset)
    reduce.addEventListener('change', paint)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', reset)
      reduce.removeEventListener('change', paint)
    }
  }, [busy])
  return (
    <pre className="asciiPaper" ref={ref} aria-hidden="true">
      {still}
    </pre>
  )
}
