// Adapted from the Modus website's donation garden. Coordinates use its 200 × 44 pixel grid.
type Pen = CanvasRenderingContext2D
type Plant = {
  c: HTMLCanvasElement
  x: number
  y: number
  h: number
  offset: number
  phase: number
  angle: number
  v: number
  color: string[]
}
type Petal = {
  x: number
  y: number
  age: number
  vx: number
  vy: number
  span: number
  spin: number
  col: string
  size: number
}
function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
const make = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const ctx = (c: HTMLCanvasElement) => {
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = false
  return g
}
const sin = Math.sin,
  clamp = (x: number) => Math.max(0, Math.min(1, x))
const square = (g: Pen, x: number, y: number, w: number, h: number, col: string) => {
  g.fillStyle = col
  g.fillRect(Math.round(x), Math.round(y), w, h)
}
function line(g: Pen, x: number, y: number, u: number, v: number, col: string, w = 1) {
  const n = Math.ceil(Math.hypot(u - x, v - y)) || 1
  for (let i = 0; i <= n; i++) square(g, x + ((u - x) * i) / n, y + ((v - y) * i) / n, w, w, col)
}
const pink = ['#ae3e74', '#ed6f9b', '#ffacbf', '#ffe3da'],
  white = ['#b792b9', '#e6cce5', '#fff0ec', '#fffbe6'],
  berry = ['#942f68', '#d54386', '#fe74b0', '#ffbdd4'],
  lilac = ['#94599f', '#ce79bd', '#efabe1', '#fff2fe']
// Hand pixelled flowers. The two smallest heads also fill the distant hillside.
const heads = [
  ['..b.b..', 'bccbcbb', '.cdddc.', 'bbefebb', '.bbdbb.', '.ba.ab.'],
  [
    '..abb.bb..',
    '.bcccbccb.',
    'bbcddcdccb',
    'bcccecccb.',
    '.bcefeccbb',
    'bccfgecccb',
    'bcbbecbbb.',
    '.abcccbb..',
    '..aba.ba..',
  ],
  [
    '....bb..bb....',
    '...bccbbccb...',
    '.bbcdcccdccbb.',
    'bcccdccbccdccb',
    'bcdcccbbbccdbb',
    '.bbcbbeebcbb..',
    'bcccbeffgebccb',
    'bcdbbegggbbccb',
    '.bbccbeebccbb.',
    'bccdbbbbbcdccb',
    'bccbccbcbbccb.',
    '.abbccbccbab..',
    '...abbbbab....',
  ],
]
function drawBloom(g: Pen, x: number, y: number, size: number, p: string[]) {
  const rows = heads[size],
    pal: Record<string, string> = {
      a: p[0],
      b: p[1],
      c: p[2],
      d: p[3],
      e: '#d16c4b',
      f: '#fff2a4',
      g: '#ffb63e',
    }
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i < rows[j].length; i++) {
      const c = pal[rows[j][i]]
      if (c) square(g, x + i - (rows[0].length >> 1), y + j - (rows.length >> 1), 1, 1, c)
    }
}
const palette = ['#211a3b', '#382454', '#774774', '#211939', '#46234b', '#936080']
function landscape() {
  const c = make(200, 44),
    g = ctx(c),
    r = random(39),
    p = palette,
    grad = g.createLinearGradient(0, 0, 0, 44)
  grad.addColorStop(0.05, p[0])
  grad.addColorStop(0.65, p[1])
  grad.addColorStop(1, p[2])
  g.fillStyle = grad
  g.fillRect(0, 0, 200, 44)
  for (let j = 0; j < 75; j++) {
    const x = r() * 200,
      y = r() * 32
    if (x > 46 && x < 154 && y > 10) continue
    square(g, x, y, 1, 1, j % 4 ? '#fcd2ff70' : '#fffbe3')
  }
  const mx = 27,
    my = 14
  for (let y = -8; y <= 8; y++)
    for (let x = -8; x <= 8; x++) {
      if (x * x + y * y > 65 || (x - 4) ** 2 + (y + 4) ** 2 < 61) continue
      square(g, mx + x, my + y, 1, 1, '#ffe7b4')
    }
  for (let i = 0; i < 2; i++)
    for (let x = 0; x < 200; x++) {
      const y = Math.floor(
        39 +
          4 * i -
          12 * Math.pow(Math.abs(x - 100) / 100, 2) +
          sin(x * 0.13 + i) * 2 +
          sin(x * 0.28 + i),
      )
      square(g, x, y, 1, 44 - y, i ? p[3] : p[4])
    }
  for (let j = 0; j < 320; j++) {
    const x = Math.floor(r() * 200),
      y = 44 - r() * (5 + 12 * Math.pow(Math.abs(x - 100) / 100, 3))
    if (x > 47 && x < 153) {
      if (j % 3 === 0) square(g, x, 41 + r() * 3, 2, 1, j % 2 ? '#ffa9d88a' : '#f186bf60')
      continue
    }
    square(g, x, y, 1, 5, j % 2 ? p[3] : p[5])
    if (j % 3 === 0) square(g, x, y, 2, 1, j % 2 ? '#ffc0dd88' : '#f468aaab')
  }
  return c
}
function branch() {
  const c = make(56, 34),
    g = ctx(c)
  const wood = '#1b122c',
    r = random(621)
  line(g, 55, 1, 34, 10, wood, 3)
  line(g, 34, 10, 18, 8, wood, 2)
  line(g, 18, 8, 4, 15, wood, 2)
  line(g, 39, 10, 33, 21, wood, 2)
  line(g, 33, 21, 23, 25, wood)
  for (let j = 0; j < 19; j++) drawBloom(g, 6 + r() * 44, 7 + r() * 7, 0, [berry, pink, lilac][j % 3])
  drawBloom(g, 7, 14, 1, pink)
  drawBloom(g, 23, 24, 1, white)
  drawBloom(g, 39, 19, 0, berry)
  drawBloom(g, 32, 8, 2, lilac)
  drawBloom(g, 43, 13, 1, pink)
  return c
}
function plants() {
  const r = random(701),
    p = palette,
    all: Plant[] = []
  function add(x: number, y: number, size: number, color: string[]) {
    const c = make(22, 53),
      g = ctx(c),
      h = 47 - y
    const offset = Math.round(r() * 6 - 3)
    line(g, 11, 8, 11 + offset, 8 + h, p[3], 2)
    line(g, 11, 8, 11 + offset, 8 + h, p[5])
    for (let i = 4; i < h; i += 4) {
      const d = i % 8 ? 1 : -1,
        x0 = 11 + (offset * i) / h
      line(g, x0, i + 10, x0 + d * 5, i + 6, p[4], 2)
      line(g, x0, i + 9, x0 + d * 4, i + 6, p[5])
    }
    drawBloom(g, 11, 8, size, color)
    all.push({ c, x, y, h, offset, phase: r() * 6, angle: 0, v: 0, color })
  }
  for (const side of [0, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = i * 6 + 1
      add(side ? 200 - x : x, 26 + Math.floor(r() * 9 + x / 8), 0, [lilac, berry, pink, white][i % 4])
    }
  }
  const settings: [number, number, number, string[]][] = [
    [7, 21, 1, pink],
    [19, 33, 2, berry],
    [34, 30, 1, white],
    [44, 37, 0, lilac],
    [9, 37, 1, white],
    [29, 42, 1, pink],
    [157, 37, 0, pink],
    [170, 34, 1, berry],
    [185, 30, 2, pink],
    [197, 22, 1, white],
    [192, 40, 1, lilac],
  ]
  for (const data of settings) add(...data)
  return all
}

export function moonGarden(link: HTMLAnchorElement) {
  const [scene, air] = link.querySelectorAll('canvas')
  const g = ctx(scene),
    a = ctx(air),
    sky = landscape(),
    branches = branch(),
    blades = plants()
  const flanks = [blades.filter((b) => b.x < 100), blades.filter((b) => b.x >= 100)]
  const petals: Petal[] = []
  const breeze = { x: -100, dx: 0, force: 0, at: -1 }
  let time = 0,
    frame = 0,
    until = 0,
    last = 0,
    previous: number | undefined
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const events = new AbortController(),
    options = { signal: events.signal }
  function tick(now: number) {
    frame = 0
    if (!last || now - last >= (petals.length ? 21 : 41)) {
      const dt = last ? Math.min(0.06, (now - last) / 1000) : 0
      time += dt
      last = now
      draw(dt)
    }
    if (now < until || petals.length) frame = requestAnimationFrame(tick)
    else last = 0
  }
  function wake() {
    if (!motion.matches || document.hidden) return
    until = performance.now() + 2500
    if (!frame) frame = requestAnimationFrame(tick)
  }
  function reset() {
    cancelAnimationFrame(frame)
    frame = last = 0
    petals.length = 0
    previous = undefined
    breeze.force = 0
    a.clearRect(0, 0, 320, 154)
    draw(0)
    wake()
  }
  link.addEventListener(
    'pointermove',
    (e) => {
      if (!motion.matches || e.pointerType !== 'mouse') return
      const x = ((e.clientX - link.getBoundingClientRect().left) * 200) / link.clientWidth
      const delta = previous === undefined ? 0 : x - previous
      breeze.dx = Math.sign(delta) || (x < 100 ? 1 : -1)
      breeze.x = x
      breeze.force = Math.min(1, breeze.force + Math.abs(delta) * 0.07 + 0.24)
      if (time - breeze.at > 0.095 || previous === undefined) {
        scatter(x, previous === undefined ? 4 : 2, false)
        breeze.at = time
      }
      previous = x
      wake()
    },
    options,
  )
  link.addEventListener(
    'pointerleave',
    () => {
      previous = undefined
    },
    options,
  )
  link.addEventListener(
    'pointerdown',
    (e) => {
      if (motion.matches && e.button === 0) {
        scatter(((e.clientX - link.getBoundingClientRect().left) * 200) / link.clientWidth, 16, true)
        wake()
      }
    },
    options,
  )
  link.addEventListener('focus', wake, options)
  motion.addEventListener('change', reset, options)
  document.addEventListener('visibilitychange', reset, options)
  function scatter(x: number, n: number, burst: boolean) {
    const r = Math.random
    for (let i = 0; i < n && petals.length < 24; i++) {
      const pool = burst && i % 3 === 0 ? blades : flanks[x < 100 ? 0 : 1]
      const b = pool[Math.floor(r() * pool.length)],
        dir = b.x < 100 ? -1 : 1
      b.v += burst ? dir * 1.4 : breeze.dx * 0.55
      petals.push({
        x: b.x + (r() - 0.5) * 5,
        y: b.y,
        age: 0,
        vx: (r() - 0.5) * 65 + (burst ? dir * 9 : breeze.dx * 24),
        vy: -(burst ? 40 : 18) - r() * 46,
        span: 1.05 + r() * 0.65,
        spin: r() * 6,
        col: b.color[2],
        size: 1.5 + r() * 1.65,
      })
    }
  }

  function draw(dt: number) {
    g.setTransform(2, 0, 0, 2, 0, 0)
    g.drawImage(sky, 0, 0)
    breeze.force *= Math.exp(-dt * 4.5)
    for (let j = 0; j < 4; j++) {
      g.globalAlpha = 0.55 + 0.45 * sin(time * 1.9 + j * 2)
      const x = [44, 70, 132, 153][j],
        y = [12, 6, 7, 16][j]
      square(g, x - 1, y, 3, 1, '#ffe4bc')
      square(g, x, y - 1, 1, 3, '#fff1f8')
    }
    g.globalAlpha = 1
    {
      g.save()
      g.translate(200, 0)
      g.rotate(0.045 * sin(time * 1.85) + 0.08 * breeze.force * breeze.dx * clamp((breeze.x - 100) / 55))
      g.drawImage(branches, -52, -2)
      g.restore()
    }
    for (const b of blades) {
      const influence = breeze.force * clamp(1 - Math.abs(b.x - breeze.x) / 70)
      const angle =
        0.105 * sin(time * 1.8 - b.x * 0.042 + b.phase * 0.23) +
        0.045 * sin(time * 3 + b.phase) +
        0.38 * influence * breeze.dx
      b.v += (angle - b.angle) * dt * 145
      b.v *= Math.exp(-dt * 10)
      b.angle += b.v * dt
      g.save()
      g.translate(b.x + b.offset, 47)
      g.rotate(b.angle)
      g.drawImage(b.c, -11 - b.offset, -8 - b.h)
      g.restore()
    }
    // A few loose petals follow the wind even when the pointer is still.
    for (let i = 0; i < 7; i++) {
      const f = (time / (4 + i * 0.4) + i * 0.371) % 1
      const x = (i % 2 ? 147 : 0) + 8 + i * 4 + 12 * f + sin(f * 9 + i) * 4,
        y = -3 + f * 49
      square(g, x, y, 2, 1, i % 3 ? '#ff94c9' : '#ffe6e1')
      square(g, x + 1, y - 1, 1, 1, '#e477ae')
    }
    const moving = petals.length > 0
    if (moving) {
      a.clearRect(0, 0, 320, 154)
      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i]
        p.age += dt
        const f = p.age / p.span
        if (f > 1) {
          petals.splice(i, 1)
          continue
        }
        p.vy += 92 * dt
        p.x += (p.vx + sin(p.age * 7 + p.spin) * 13) * dt
        p.y += p.vy * dt
        a.save()
        a.translate(p.x + 60, p.y + 55)
        a.rotate(p.spin + p.age * 4)
        a.scale(p.size, 0.3 + Math.abs(sin(p.age * 7 + p.spin)) * p.size * 0.69)
        a.globalAlpha = clamp((1 - f) * 3)
        a.fillStyle = p.col
        a.fillRect(-0.65, -0.5, 1.3, 1)
        a.fillRect(-0.99, -0.25, 1.98, 0.5)
        a.fillStyle = '#fff4e7'
        a.fillRect(-0.5, -0.35, 0.57, 0.31)
        a.restore()
      }
    }
  }
  draw(0)
  wake()

  return () => {
    events.abort()
    cancelAnimationFrame(frame)
  }
}
