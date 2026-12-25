import { generator } from './galaxy'

const orbit = [
  '.....hhh....',
  '...hhhhhrr..',
  '..hghhhhrr.h',
  '..hhhhrrr.h.',
  '..hhrggrhh..',
  '..grhhhrrr..',
  '.hhhrrrdr...',
  'h..rrrdd....',
  '....ddd.....',
]
const palette: Record<string, string> = { h: '#fffff1', g: '#ffca76', r: '#aaa7bd', d: '#756989' }
export function donationSky(link: HTMLAnchorElement, canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')
  if (!c) return
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const events = new AbortController()
  const options = { signal: events.signal }
  const rng = generator(4422)
  const tau = Math.PI * 2
  const stars = Array.from({ length: 34 }, () => [rng(), rng(), rng() * tau])
  const cloud = Array.from({ length: 28 }, () => [rng(), rng(), rng(), rng()])
  let frame = 0,
    timer = 0,
    w = 0,
    h = 0,
    dx = 0
  const dot = (x: number, y: number, color: string, opacity = 1, size = 1) => {
    c.globalAlpha = opacity
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), size, size)
  }
  const draw = (t: number) => {
    const u = Math.sin(t * Math.PI) ** 2,
      phase = t * tau
    const x = (w === h ? 17 : h === 34 ? 18 : 22) + dx * u * 2,
      y = h / 2 - 2 * u
    c.clearRect(-40, -40, w + 80, h + 80)
    c.save()
    c.beginPath()
    c.roundRect(1, 1, w - 2, h - 2, h / 2)
    c.clip()
    for (const [a, b, p] of stars)
      if (b < 0.2 || b > 0.78 || a * w < 34 || a * w > w - 10)
        dot(a * w + u * dx * 3, b * h, palette.h, 0.18 + 0.16 * Math.sin(p + phase), p > 5.7 ? 2 : 1)
    if (t) {
      const glow = c.createRadialGradient(x, y, 0, x, y, 20)
      glow.addColorStop(0, '#f1d5ff')
      glow.addColorStop(1, '#d1ceff00')
      c.globalAlpha = u * 0.38
      c.fillStyle = glow
      c.fillRect(0, 0, w, h)
    }
    c.restore()
    for (let j = 0; j < 33; j++) {
      const a = (j * tau) / 33 + phase
      dot(x + Math.cos(a) * (14 + u * 7), y + Math.sin(a) * 4 - Math.cos(a) * 5, palette.h, 0.46)
    }
    orbit.forEach((row, i) =>
      [...row].forEach((key, j) => {
        if (palette[key]) dot(x + 2 * j - 12, y + 2 * i - 9, palette[key], 1, 2)
      }),
    )
    if (t)
      for (const [a, r, s, k] of cloud) {
        const q = Math.max(0, Math.min(1, (t - a * 0.18) / 0.8)),
          angle = s * tau + q * 4,
          rad = 14 + q * (18 + r * 12)
        const px = x + Math.cos(angle) * rad,
          py = y + rad * (0.55 * Math.sin(angle) - 0.65 * Math.cos(angle))
        if (w !== h && px > 34 && Math.abs(py - h / 2) < 10) continue
        dot(
          px + dx * u * 4,
          py,
          k < 0.3 ? palette.h : palette.r,
          Math.sin(q * Math.PI) * 0.93,
          r < 0.2 ? 2 : 1,
        )
      }
    c.globalAlpha = 1
  }
  const reset = () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    w = link.offsetWidth
    h = link.offsetHeight
    canvas.width = (w + 40) * 2
    canvas.height = (h + 80) * 2
    canvas.style.width = w + 40 + 'px'
    canvas.style.height = h + 80 + 'px'
    c.scale(2, 2)
    c.translate(40, 40)
    draw(0)
    if (motion.matches && !document.hidden && w === h) timer = window.setTimeout(play, 2600)
  }
  function play() {
    if (!motion.matches || document.hidden) return
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / 1470)
      draw(t < 1 ? t : 0)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  const observer = new ResizeObserver(reset)
  observer.observe(link)
  link.addEventListener(
    'pointermove',
    (e) => {
      dx = ((e.clientX - link.getBoundingClientRect().left) * 2) / w - 1
    },
    options,
  )
  link.addEventListener(
    'pointerleave',
    () => {
      dx = 0
    },
    options,
  )
  link.addEventListener('pointerenter', play, options)
  link.addEventListener('focus', play, options)
  motion.addEventListener('change', reset, options)
  document.addEventListener('visibilitychange', reset, options)
  reset()
  return () => {
    observer.disconnect()
    events.abort()
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }
}
