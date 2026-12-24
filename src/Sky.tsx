import { useEffect, useRef } from 'react'

// Generate a soft patch of raking light on fine-grained paper once, then composite it.
// The three channels have subtly different falloff at the edge of the light.
function paperLight() {
  const texture = document.createElement('canvas')
  const side = 768
  texture.width = texture.height = side
  const c = texture.getContext('2d')!
  const pixels = c.createImageData(side, side)
  let seed = 811
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let j = 0; j < side; j++) {
    const y = (2 * j) / side - 1
    for (let i = 0; i < side; i++) {
      const x = (2 * i) / side - 1
      const edge = x + 0.34 * y + 0.14 * y * y
      const grain = random() + random() - 1
      const envelope = Math.max(0, 1 - x * x - y * y) ** 2
      const spread = 0.04 + 0.14 * (y + 0.25) ** 2
      const beam = Math.exp(-Math.abs(edge) / (edge < 0 ? 0.34 : spread))
      const rim = Math.exp(-Math.abs(edge + 0.035) / (0.018 + spread * 0.42))
      const fill = Math.exp(-3 * Math.abs(edge - 0.22))
      const mix = (0.84 + 0.43 * grain) * envelope
      const at = (j * side + i) * 4
      pixels.data[at] = (beam * 38 + rim * 32 + fill * 6) * mix
      pixels.data[at + 1] = (beam * 27 + rim * 25 + fill * 15) * mix
      pixels.data[at + 2] = (beam * 19 + rim * 16 + fill * 28) * mix
      pixels.data[at + 3] = 255
    }
  }
  c.putImageData(pixels, 0, 0)
  return texture
}
export function Sky() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let light: HTMLCanvasElement | undefined
    let w = 0,
      h = 0,
      x = 0,
      y = 0,
      tx = 0,
      ty = 0,
      last = 0,
      time = 0,
      frame = 0,
      opacity = 0
    const size = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w
      canvas.height = h
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = opacity = 0
      ctx.clearRect(0, 0, w, h)
    }
    const paint = (now: number) => {
      frame = 0
      if (document.hidden || reduced.matches || now - last > 1650) {
        stop()
        return
      }
      const dt = Math.min(55, Math.max(0, now - time))
      time = now
      const approach = 1 - Math.exp(-dt / 185)
      x += (tx - x) * approach
      y += (ty - y) * approach
      opacity += (1 - opacity) * (1 - Math.exp(-dt / 135))
      const age = Math.min(1, Math.max(0, (now - last - 220) / 1400))
      const strength = opacity * (1 - age * age * (3 - 2 * age))
      ctx.clearRect(0, 0, w, h)
      light ??= paperLight()
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(-0.7 + (0.52 * x) / w - (0.19 * y) / h)
      ctx.globalAlpha = 0.83 * strength
      const width = Math.max(w * 0.92, 660),
        height = Math.max(h * 2.15, 890)
      ctx.drawImage(light, -width * 0.5, -height * 0.5, width, height)
      ctx.restore()
      frame = requestAnimationFrame(paint)
    }
    function move(e: PointerEvent) {
      if (!w || !h || reduced.matches) return
      tx = e.clientX
      ty = e.clientY
      last = performance.now()
      if (!frame) {
        time = last
        x = tx
        y = ty
        frame = requestAnimationFrame(paint)
      }
    }
    const observer = new ResizeObserver(size)
    observer.observe(canvas)
    size()
    document.addEventListener('visibilitychange', stop)
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      stop()
      document.removeEventListener('visibilitychange', stop)
      window.removeEventListener('pointermove', move)
      observer.disconnect()
    }
  }, [])
  return (
    <div className="sky" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  )
}
