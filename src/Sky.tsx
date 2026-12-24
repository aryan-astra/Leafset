import { useEffect, useRef } from 'react'

const { abs, exp, floor, hypot, max, min, sin } = Math
const unit = (n: number) => max(0, min(n, 1))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function grain(x: number, y: number) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function noise(x: number, y: number) {
  const a = floor(x),
    b = floor(y)
  const u = x - a,
    v = y - b
  return mix(mix(grain(a, b), grain(a + 1, b), u), mix(grain(a, b + 1), grain(a + 1, b + 1), u), v)
}
function texture(x: number, y: number) {
  return (
    0.52 * noise(x, y) +
    0.28 * noise(x * 2.36, y * 2.36) +
    0.14 * noise(x * 5.7, y * 5.7) +
    0.06 * noise(x * 14, y * 14)
  )
}
// Render the type once per size. The pointer only moves composited layers.
function typeset(canvas: HTMLCanvasElement, banner: boolean) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const ratio = min(devicePixelRatio, 2, Math.sqrt(5500000 / (w * h)))
  canvas.width = Math.round(w * ratio)
  canvas.height = Math.round(h * ratio)
  ctx.scale(ratio, ratio)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const phone = w < 660
  const size = banner ? 6 : min(10, max(phone ? 6 : 7, w / 192))
  const step = size * 0.61
  const line = size * 0.97
  const mx = w * (banner ? 0.81 : phone ? 0.778 : 0.799)
  const my = h * (banner ? 0.35 : phone ? 0.157 : 0.21)
  const r = banner ? min(h * 0.24, w * 0.065) : min(w * 0.083, h * 0.075, 72)
  const haze = ctx.createRadialGradient(mx, my, r * 0.4, mx, my, r * 3.45)
  haze.addColorStop(0, '#efdabf13')
  haze.addColorStop(0.38, '#efdabf07')
  haze.addColorStop(1, '#efdabf00')
  ctx.fillStyle = haze
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#f2e7d7'
  ctx.font = size + 'px "Courier New",monospace'
  for (let i = 0; i * step < w; i++) {
    const x = i * step,
      u = x / w
    const edge = abs(u - 0.5) * 2
    // A far ridge, with a second stratum of slanting hatching below the snow line.
    const peak = texture(u * 7.5, 5.9) * 0.21 + texture(u * 30, 1.8) * 0.045
    const horizon = banner
      ? 0.93 - 0.32 * peak * 4 - 0.12 * edge
      : 0.96 - (0.38 + edge * 0.98) * (peak + 0.06 * edge)
    for (let j = 0; j * line < h; j++) {
      const y = j * line,
        v = y / h
      const g = grain(i, j),
        f = grain(i + 529, j + 39)
      if (hypot(x - mx, y - my) < r * 1.03) continue
      const alpha = banner
        ? unit((u - 0.16) * 2)
        : unit((hypot((u - 0.5) * (phone ? 0.64 : 1.56), (v - 0.47) * 1.26) - 0.255) * 4.8)
      if (alpha === 0) continue
      const clearFooter = unit((abs(x - w / 2) - 70) / 72) + unit((h - y - 66) / 40)
      const clearBrand = unit((x - 157) / 50) + unit((y - 63) / 35)
      let glyph = '.',
        light = 0
      if (v >= horizon) {
        const d = v - horizon
        const side = u < 0.5 ? -1 : 1
        const crags = texture(u * 30 + side * d * 12, v * 7)
        const shaded = unit((crags - 0.25) * 2.3)
        const frost = unit(1 - d * 5.6) * unit((1 - v) * 10)
        const tone = unit(shaded * frost * (g * 0.78 + 0.66))
        glyph = ' ..:;!+x*#%@'[floor(tone * 11)]
        light = 0.13 + 0.46 * tone
        if (d < line / h) {
          glyph = g > 0.66 ? '-' : '.'
          light = 0.58
        }
      } else {
        // Warp the band of stardust and break it up into small, uneven clusters.
        const drift = texture(u * 5, v * 6)
        const band =
          v -
          (banner
            ? 0.72 - 0.59 * u
            : phone
              ? 0.16 + 0.25 * u
              : 0.62 - 0.84 * u + 0.14 * sin(u * 5 + 2.5)) +
          (drift - 0.5) * 0.38
        const density = exp(-band * band * 50) * unit((texture(u * 12, v * 19) - 0.26) * 2.2)
        if (g < density * 0.57) {
          glyph = f > 0.94 ? '+' : f > 0.8 ? ':' : '.'
          light = (0.18 + f * 0.37) * (0.54 + density * 0.58)
        }
        if (g > 0.981) {
          glyph = f > 0.968 ? '*' : f > 0.87 ? '+' : '.'
          light = 0.24 + f * 0.63
        }
      }
      if (light && glyph !== ' ') {
        ctx.globalAlpha = unit(light * alpha * (banner ? 1 : min(1, clearBrand, clearFooter)))
        ctx.fillText(glyph, x, y)
      }
    }
  }
  // A second, tighter type grid keeps the crescent sharp even on small screens.
  const cell = max(1.85, r / 21)
  ctx.font = 'bold ' + cell * 1.59 + 'px "Courier New",monospace'
  for (let i = -24; i <= 24; i++)
    for (let j = -16; j <= 16; j++) {
      const x = i * cell,
        y = j * cell * 1.52
      const d = hypot(x, y) / r
      if (d > 1) continue
      const lit = hypot(x - r * 0.43, y + r * 0.32) / r
      const t = grain(i, j)
      const value = unit((lit - 0.915) * 8)
      ctx.globalAlpha = (0.085 + 0.85 * value) * (0.72 + 0.28 * t)
      ctx.fillText(value < 0.1 ? (d > 0.95 ? ':' : '.') : '=+x*#%@'[floor(t * 7)], mx + x, my + y)
    }
}
const lights = [
  [0.092, 0.34],
  [0.187, 0.183],
  [0.269, 0.658],
  [0.356, 0.089],
  [0.624, 0.165],
  [0.694, 0.723],
  [0.865, 0.461],
  [0.942, 0.103],
  [0.067, 0.64],
  [0.756, 0.35],
]
export function Sky({ busy = false, banner = false }: { busy?: boolean; banner?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const sky = ref.current!
    const canvas = sky.querySelector('canvas')!
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const observer = new ResizeObserver(() => typeset(canvas, banner))
    observer.observe(canvas)
    const reset = () => {
      sky.style.removeProperty('transform')
    }
    const move = (e: PointerEvent) => {
      if (reduce.matches || e.pointerType !== 'mouse') return
      const x = (e.clientX / innerWidth - 0.5) * 10,
        y = (e.clientY / innerHeight - 0.5) * 7
      sky.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    }
    if (!banner) window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', reset)
    reduce.addEventListener('change', reset)
    return () => {
      observer.disconnect()
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', reset)
      reduce.removeEventListener('change', reset)
    }
  }, [banner])
  return (
    <div
      className={'sky' + (busy ? ' connecting' : '') + (banner ? ' panorama' : '')}
      aria-hidden="true"
      ref={ref}
    >
      <canvas />
      {!banner &&
        lights.map(([x, y], i) => (
          <pre
            key={i}
            style={{ left: x * 100 + '%', top: y * 100 + '%', animationDelay: -i * 2.47 + 's' }}
          >
            {i % 3 === 0 ? "   .\n   |\n-- + --\n   |\n   '" : "  .\n- + -\n  '"}
          </pre>
        ))}
    </div>
  )
}
