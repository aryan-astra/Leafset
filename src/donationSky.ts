import { generator } from './galaxy'

// Bit by Bit, study 08. Both sizes use the same two-pixel planet.
const planet = [
  '....hhh...',
  '..hhhhgr..',
  '.hhhhggrr.',
  '.hhgrrrrdd',
  'hgggrrdrrd',
  'hgrrrddd.d',
  '.rrrddd.d.',
  '..ddddd...',
]
const palette: Record<string, string> = { h: '#fff2d8', g: '#ffd99d', r: '#dc9eb4', d: '#946484' }
const tilt = -0.48
const cos = Math.cos(tilt),
  sin = Math.sin(tilt)
export function donationSky(link: HTMLAnchorElement, canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')
  if (!c) return
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const events = new AbortController()
  const options = { signal: events.signal }
  const rng = generator(918)
  const tau = Math.PI * 2
  const stars = Array.from({ length: 36 }, () => [rng(), rng(), rng() * tau])
  let frame = 0,
    timer = 0,
    w = 0,
    h = 0,
    dx = 0
  function orbitPixel(
    ctx: CanvasRenderingContext2D,
    a: number,
    rx: number,
    ry: number,
    size: number,
    color: string,
  ) {
    const x = rx * Math.cos(a),
      y = ry * Math.sin(a)
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x * cos - y * sin), Math.round(x * sin + y * cos), size, size)
  }
  const draw = (t: number) => {
    const phase = t * tau,
      u = Math.sin(t * Math.PI) ** 2,
      angle = phase - Math.sin(phase) * 0.6
    const small = w === h,
      cx = small ? w / 2 : h === 34 ? 18 : 22,
      cy = h / 2
    c.clearRect(-40, -40, w + 80, h + 80)
    c.save()
    c.beginPath()
    c.roundRect(0.8, 0.8, w - 1.6, h - 1.6, h / 2)
    c.clip()
    const bg = c.createLinearGradient(0, 0, w, h)
    bg.addColorStop(0, '#201b2c')
    bg.addColorStop(0.25, '#382537')
    bg.addColorStop(1, '#201b2c')
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#fff2e1'
    for (const [a, b, p] of stars) {
      const x = a * w,
        y = b * h
      if (x < 32 || y < 7 || y > h - 8 || x > w - 13) {
        c.globalAlpha = 0.24 + 0.18 * Math.sin(p + phase)
        c.beginPath()
        c.arc(x + u * 2 * dx, y, 0.38 + p * 0.055, 0, tau)
        c.fill()
      }
    }
    c.globalAlpha = 1
    if (!small) {
      for (let i = 0; i < 10; i++) {
        c.fillStyle = i % 2 ? palette.r + '99' : palette.g + '77'
        c.fillRect(w - 15 + (i % 4) * 3, h - 12 + Math.floor(i / 4) * 3 - Math.floor(7 * u), 2, 2)
      }
    }
    const glow = c.createRadialGradient(cx, cy, 0, cx, cy, 23)
    glow.addColorStop(0, palette.r)
    glow.addColorStop(1, palette.r + '00')
    c.fillStyle = glow
    c.globalAlpha = 0.15 + 0.13 * u
    c.fillRect(0, 0, w, h)
    c.restore()
    c.save()
    c.translate(cx + dx * u * 2, cy - u * 1.4)
    for (let i = 0; i < 36; i++)
      orbitPixel(c, (i * tau) / 36 + phase, 14 + 14 * u, 4 + 2 * u, 1, i % 3 ? palette.r : palette.g)
    planet.forEach((row, i) => {
      for (let j = 0; j < row.length; j++) {
        if (row[j] === '.') continue
        const offset = (i + j * 7) * 2.31,
          spread = u * (j + i > 10 ? 9 : 1)
        c.fillStyle = palette[row[j]]
        c.fillRect(
          Math.round(-10 + j * 2 + spread * Math.cos(offset + angle)),
          Math.round(-8 + i * 2 + spread * Math.sin(offset + angle)),
          2,
          2,
        )
      }
    })
    for (let i = 0; i < 18; i++)
      orbitPixel(c, i * 0.64 + angle, 13 + u * 27, 3 + u * 6, 2, i % 3 ? palette.g : palette.r)
    c.restore()
  }
  const reset = () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    w = link.offsetWidth
    h = link.offsetHeight
    // The account sits at the rail's bottom right. Let particles spill into
    // the free space above and to the left without enlarging its scroll area.
    const height = h + (w === h ? 40 : 80)
    canvas.width = (w + 40) * 2
    canvas.height = height * 2
    canvas.style.width = w + 40 + 'px'
    canvas.style.height = height + 'px'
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
