import { generator } from './galaxy'
import { Nova } from './Sky'

// A small version of the welcome-page nova just above the cup's rim.
// No idle render loop. The underlying SVG is usable even without canvas.
export function donationSky(link: HTMLAnchorElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const events = new AbortController()
  const options = { signal: events.signal }
  const rng = generator(4079)
  const size = 40
  const ratio = Math.min(3, Math.max(1, window.devicePixelRatio))
  canvas.width = canvas.height = Math.round(size * ratio)
  ctx.scale(ratio, ratio)
  let frame = 0,
    timer = 0
  function stop() {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    ctx?.clearRect(0, 0, size, size)
  }
  function schedule(first = false) {
    stop()
    if (!motion.matches || document.hidden) return
    timer = window.setTimeout(light, first ? 2300 : 8500 + rng() * 5000)
  }
  function light() {
    stop()
    if (!motion.matches || document.hidden || !ctx) return
    const nova = new Nova(20, 20, 0, 13 + rng() * 4, 'click', rng)
    const start = performance.now()
    const tick = (now: number) => {
      ctx.clearRect(0, 0, size, size)
      if (nova.paint(ctx, Math.max(0, now - start) / 1000, { x: 20, y: 20, weight: 0 }))
        frame = requestAnimationFrame(tick)
      else schedule()
    }
    frame = requestAnimationFrame(tick)
  }
  const reset = () => schedule(true)
  link.addEventListener('pointerenter', light, options)
  link.addEventListener('focus', light, options)
  motion.addEventListener('change', reset, options)
  document.addEventListener('visibilitychange', reset, options)
  reset()
  return () => {
    events.abort()
    stop()
  }
}
