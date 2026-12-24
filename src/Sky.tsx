import { useEffect, useRef } from 'react'

// A travelling wave sampled in type. Stop drawing once the last impulse has dissipated.
export function Sky({ busy = false, banner = false }: { busy?: boolean; banner?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let w = 0,
      h = 0,
      x = 0,
      y = 0,
      targetX = 0,
      targetY = 0,
      last = -Infinity,
      frame = 0,
      prev = 0
    function resize() {
      const box = canvas.getBoundingClientRect()
      w = box.width
      h = box.height
      const scale = Math.min(devicePixelRatio, 2)
      canvas.width = Math.round(scale * w)
      canvas.height = Math.round(scale * h)
      ctx!.scale(scale, scale)
      ctx!.font = (w < 600 ? '9' : '11') + 'px "Courier New", monospace'
      ctx!.textAlign = 'center'
    }
    function tick(t: number) {
      frame = 0
      if (!ctx) return
      ctx.clearRect(0, 0, w, h)
      const age = t - last
      if (reduced.matches || age >= 1710 || document.hidden) return
      const dt = Math.min(t - prev, 60)
      prev = t
      const ease = 1 - Math.exp(-dt / 100)
      x += (targetX - x) * ease
      y += (targetY - y) * ease
      const fade = Math.min(1, Math.max(0, (1710 - age) / 1520)) ** 2
      const a = Math.min(h * 0.19, 146),
        stride = w < 600 ? 9 : 11,
        phase = t * 0.0016
      const center = h * 0.5
      const ink = '..:;+x=~*'
      // The offset of successive wave fronts creates depth without moving the page.
      for (let i = 0; i < w / stride + 1; i++) {
        const px = i * stride,
          u = (px - x) / Math.max(w, 550)
        const attenuation = 0.18 + 0.82 * Math.exp(-5 * u * u)
        for (let j = -17; j <= 17; j++) {
          const v = j / 17
          const theta = 6 * u + phase + v
          const py =
            y + a * (Math.sin(theta) * 0.59 + Math.sin(11 * u - phase * 0.76 + v * 2) * 0.32 + v * 0.77)
          if (py < 0 || py > h) continue
          const d = Math.abs(v),
            density = 0.5 + 0.5 * Math.cos(9 * u + v * 5 - phase)
          const seed = ((i * 439 + j * 7919) ** 2 % 997) / 997
          if (seed < 0.13 + d * 0.31) continue
          const mask = banner
            ? 0.55
            : Math.min(
                1,
                0.1 +
                  Math.max(
                    0,
                    Math.abs(px - w * 0.5) - Math.min(w * 0.42, 310),
                    Math.abs(py - center) - 143,
                  ) /
                    100,
              )
          ctx.globalAlpha = fade * attenuation * mask * (1 - d * d) * (0.18 + 0.45 * density)
          ctx.fillStyle = seed > 0.78 ? '#ecd3a6' : '#dce3ed'
          const letter =
            seed > 0.973
              ? 'xyft{}[]^'[Math.abs(i + j) % 9]
              : ink[Math.floor((density * 0.64 + seed * 0.34) * ink.length)]
          ctx.fillText(letter, px, py)
        }
      }
      ctx.globalAlpha = 1
      frame = requestAnimationFrame(tick)
    }
    function move(e: PointerEvent) {
      if (reduced.matches) return
      const box = canvas.getBoundingClientRect()
      if (banner && (e.clientY < box.top || e.clientY > box.bottom)) return
      targetX = e.clientX - box.left
      targetY = e.clientY - box.top
      last = performance.now()
      if (!frame) {
        x = targetX
        y = targetY
        prev = last
        frame = requestAnimationFrame(tick)
      }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      window.removeEventListener('pointermove', move)
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [banner])
  return (
    <div className={'sky' + (busy ? ' connecting' : '')} aria-hidden="true">
      <canvas ref={ref} />
    </div>
  )
}
