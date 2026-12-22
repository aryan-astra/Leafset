import { useEffect, useRef } from 'react'

// Scatter fine type along a warped stellar band. Seed the drawing so resize
// and sign-in never replace the composition with a different sky.
function atlas(c: HTMLCanvasElement, w: number, h: number) {
  const ctx = c.getContext('2d')!
  const d = Math.min(2, devicePixelRatio, Math.sqrt(6200000 / (w * h)))
  c.width = Math.ceil(w * d)
  c.height = Math.ceil(h * d)
  ctx.scale(d, d)
  let seed = 1979
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  const gaussian = () => (random() + random() + random() + random() - 2) * 1.7
  const small = w < 700
  const paper = '#f6ebd7'
  const ink = '#c8cdd6'
  function dot(x: number, y: number, r: number, a: number) {
    ctx.globalAlpha = a
    ctx.fillRect(x, y, r, r)
  }
  function star(x: number, y: number, r: number) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 9)
    glow.addColorStop(0, '#ffedd89e')
    glow.addColorStop(0.24, '#f5e7d72a')
    glow.addColorStop(1, '#fbebda00')
    ctx.fillStyle = glow
    ctx.fillRect(x - r * 9, y - r * 9, r * 18, r * 18)
    ctx.fillStyle = paper
    ctx.beginPath()
    ctx.moveTo(x, y - r * 4)
    ctx.quadraticCurveTo(x + 0.3, y - 0.3, x + r * 3, y)
    ctx.quadraticCurveTo(x + 0.3, y + 0.3, x, y + r * 4)
    ctx.quadraticCurveTo(x - 0.3, y + 0.3, x - r * 3, y)
    ctx.quadraticCurveTo(x - 0.3, y - 0.3, x, y - r * 4)
    ctx.fill()
  }
  ctx.fillStyle = paper
  for (let i = 0; i < Math.min((w * h) / 380, 5800); i++)
    dot(random() * w, random() * h, 0.45 + random() ** 4 * 1.1, 0.15 + random() ** 3 * 0.72)
  const band = (x: number) => 0.79 - 0.54 * x + 0.075 * Math.cos(5 * x + 0.7) + 0.025 * Math.sin(18 * x)
  const area = Math.min(1900000, w * h)
  ctx.font = '10px Consolas,monospace'
  for (let i = 0; i < area / 15; i++) {
    const t = random() * 1.1 - 0.05
    const spread = gaussian() * (0.042 + 0.074 * (0.5 + 0.5 * Math.cos(t * 12))) * h
    const y = h * band(t) + spread
    const x = w * t + Math.sin(y * 0.034 + t * 10) * 18 + gaussian() * 12
    ctx.fillStyle = i % 4 ? ink : paper
    dot(x, y, 0.34 + random() ** 3 * 0.86, 0.04 + random() ** 3 * 0.35)
    if (i % 83 === 0) {
      ctx.globalAlpha = 0.12 + random() * 0.3
      ctx.fillText(['·', '+', '∗', ':', '′', '⋅', '−'][i % 7], x, y)
    }
  }
  // Fine oblique arcs, tick marks and letters echo the figures in a paper.
  for (const side of [-1, 1]) {
    ctx.save()
    const r = Math.min(w * 0.45, h * 0.66)
    ctx.translate(side === 1 ? w * 0.9 : w * 0.09, side === 1 ? h * 0.27 : h * 0.72)
    ctx.rotate(-0.49)
    ctx.lineWidth = 0.65
    for (const [i, k] of [1, 0.76, 0.45].entries()) {
      ctx.beginPath()
      ctx.ellipse(0, 0, r * k, r * (0.24 + 0.025 * i), i * 0.15, 0, Math.PI * 2)
      ctx.globalAlpha = 0.18 - i * 0.028
      ctx.strokeStyle = paper
      ctx.stroke()
    }
    for (let i = 0; i < 142; i++) {
      const t = (Math.PI * 2 * i) / 142
      const x = r * Math.cos(t),
        y = r * 0.24 * Math.sin(t)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(t) * 2, y + Math.sin(t) * (i % 5 ? 3 : 7))
      ctx.stroke()
    }
    ctx.restore()
  }
  const groups = [
    [
      [0.025, 0.33],
      [0.094, 0.305],
      [0.132, 0.38],
      [0.205, 0.33],
      [0.251, 0.43],
    ],
    [
      [0.04, 0.74],
      [0.123, 0.708],
      [0.18, 0.775],
      [0.263, 0.654],
      [0.24, 0.59],
    ],
    [
      [0.754, 0.318],
      [0.801, 0.249],
      [0.88, 0.275],
      [0.914, 0.176],
      [0.98, 0.2],
    ],
    [
      [0.77, 0.7],
      [0.856, 0.641],
      [0.945, 0.72],
      [0.93, 0.815],
    ],
  ]
  for (const [i, pts] of groups.entries()) {
    ctx.beginPath()
    for (const [x, y] of pts) ctx.lineTo(x * w, y * h)
    ctx.strokeStyle = ink
    ctx.globalAlpha = 0.28
    ctx.stroke()
    for (const [j, [x, y]] of pts.entries()) {
      ctx.globalAlpha = 0.9
      if (j === 1 || j === 3) star(x * w, y * h, j === 1 ? 2.15 : 1.45)
      else {
        ctx.fillStyle = paper
        dot(x * w, y * h, 2, 0.87)
      }
      if (j === 1 || j === 3) {
        ctx.font = 'italic ' + (small ? 12 : 15) + 'px Georgia,serif'
        ctx.fillStyle = paper
        ctx.globalAlpha = 0.65
        ctx.fillText(
          ['α', 'β', 'λ', 'Σ', 'π', 'θ', 'φ', 'δ'][2 * i + (j === 1 ? 0 : 1)],
          x * w + 10,
          y * h - 7,
        )
      }
    }
  }
  ctx.globalAlpha = 0.8
  for (let i = 0; i < area / 37000; i++) star(random() * w, random() * h, 0.65 + random() ** 2 * 1.12)
}
export function Sky({ busy }: { busy: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const resize = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => atlas(c, c.clientWidth, c.clientHeight))
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || reduced.matches) return
      c.style.transform =
        'translate3d(' +
        (0.5 - e.clientX / innerWidth) * 14 +
        'px,' +
        (0.5 - e.clientY / innerHeight) * 10 +
        'px,0)'
    }
    const reset = () => c.style.removeProperty('transform')
    const observer = new ResizeObserver(resize)
    observer.observe(c)
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', reset)
    reduced.addEventListener('change', reset)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', reset)
      reduced.removeEventListener('change', reset)
    }
  }, [])
  return (
    <div className={'sky' + (busy ? ' waiting' : '')} aria-hidden="true">
      <canvas ref={ref} />
    </div>
  )
}
