import { generator, fade } from './galaxy'
import { Nova } from './Sky'

// A tiny landscape cut from a one-pixel grid. Keep the center clear for the label.
function field(width: number, height: number, compact: boolean) {
  const plate = document.createElement('canvas')
  plate.width = width
  plate.height = height
  const g = plate.getContext('2d')!
  const rng = generator(9367)
  const night = g.createLinearGradient(0, 0, 0, height)
  night.addColorStop(0, '#211a29')
  night.addColorStop(0.55, compact ? '#322332' : '#412842')
  night.addColorStop(1, compact ? '#4d303f' : '#a65b68')
  g.fillStyle = night
  g.fillRect(0, 0, width, height)
  if (!compact) {
    // Gold crescent, with the same stepped silhouette as the horizon.
    g.fillStyle = '#ffe4aa'
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++) {
        if (x * x + y * y <= 37 && (x - 3) ** 2 + (y + 2) ** 2 > 30) g.fillRect(24 + x, 14 + y, 1, 1)
      }
    for (const [layer, color] of ['#92546a', '#62374f', '#342135', '#1d1825'].entries()) {
      g.fillStyle = color
      for (let x = 0; x < width; x++) {
        const distance = Math.min(x, width - x)
        const ridge = 2.3 * Math.sin(x * 0.22 + layer * 3) + 1.7 * Math.sin(x * 0.47 + layer)
        const edge = 16 + layer * 4 + distance * 0.29 + ridge + rng() * 2
        g.fillRect(x, Math.floor(edge), 1, height)
      }
    }
    const dusk = g.createLinearGradient(0, 0, width, 0)
    for (const stop of [0, 0.17, 0.39, 0.61, 0.83, 1])
      dusk.addColorStop(stop, stop > 0.2 && stop < 0.8 ? '#211725dc' : '#21172500')
    g.fillStyle = dusk
    g.fillRect(0, 0, width, height)
    for (let i = 0; i < 55; i++) {
      const x = 9 + Math.floor(rng() * 31)
      g.fillStyle = ['#ffdcaa', '#cb8a8e', '#d984a2'][i % 3]
      g.fillRect(i % 2 ? x : width - x, Math.floor(24 + 0.19 * x + rng() * 8), 1, 1)
    }
  } else {
    const outline = [
      '011000110',
      '100101001',
      '100010001',
      '100000001',
      '010000010',
      '001000100',
      '000101000',
      '000010000',
    ]
    g.fillStyle = '#ffd9c1'
    outline.forEach((row, y) =>
      [...row].forEach((p, x) => {
        if (p === '1') g.fillRect(8 + x * 2, 9 + y * 2, 2, 2)
      }),
    )
  }
  return plate
}

export function donationSky(link: HTMLAnchorElement, canvas: HTMLCanvasElement, compact: boolean) {
  const width = compact ? 34 : 158,
    height = compact ? 34 : 38
  const bg = field(width, height, compact)
  canvas.width = width * 3
  canvas.height = height * 3
  const ctx = canvas.getContext('2d')!
  ctx.scale(3, 3)
  const rng = generator(4079)
  const stars = Array.from({ length: compact ? 18 : 64 }, () => ({
    x: rng() * width,
    y: rng() * height * (compact ? 1 : 0.76),
    phase: rng() * 6.28,
    size: 0.5 + rng() ** 4 * 0.88,
  }))
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const events = new AbortController()
  const options = { signal: events.signal }
  const pointer = { x: width / 2, y: height / 2, weight: 0 }
  let burst: Nova | undefined,
    frame = 0,
    last = 0,
    until = 0,
    elapsed = 0
  function paint() {
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(bg, 0, 0, width, height)
    ctx.imageSmoothingEnabled = true
    ctx.fillStyle = '#fff3d9'
    for (const star of stars) {
      const dx = star.x - pointer.x,
        dy = star.y - pointer.y
      const d = Math.hypot(dx, dy)
      const pull = (pointer.weight * fade(1 - d / 24) * 6) / Math.max(1, d)
      ctx.globalAlpha =
        (0.68 + 0.32 * Math.sin(elapsed * 2.7 + star.phase)) *
        (compact
          ? Math.hypot(star.x - 17, star.y - 17) > 10
            ? 0.85
            : 0.16
          : Math.abs(star.x - width / 2) > 34
            ? 1
            : 0.15)
      ctx.fillRect(star.x + dx * pull, star.y + dy * pull, star.size, star.size)
    }
    ctx.globalAlpha = 1
    if (burst && !burst.paint(ctx, elapsed, pointer)) burst = undefined
  }
  function tick(now: number) {
    frame = 0
    if (now - last >= 32 || !last) {
      if (last) elapsed += Math.min(0.08, (now - last) / 1000)
      last = now
      paint()
    }
    if (now < until || burst) frame = requestAnimationFrame(tick)
    else last = 0
  }
  function wake() {
    if (!motion.matches || document.hidden) return
    until = performance.now() + 3100
    if (!frame) frame = requestAnimationFrame(tick)
  }
  function move(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    pointer.x = ((e.clientX - rect.left) * width) / rect.width
    pointer.y = ((e.clientY - rect.top) * height) / rect.height
    pointer.weight = motion.matches ? 1 : 0
    burst?.move(pointer.x, pointer.y, elapsed)
    wake()
  }
  function light() {
    if (!motion.matches) return
    const x = compact ? 17 : pointer.x < width / 2 ? 27 : width - 28
    burst = new Nova(x, compact ? 17 : 20, elapsed, compact ? 17 : 25, 'click', rng)
    wake()
  }
  let timer: number | undefined
  function schedule(first = false) {
    window.clearTimeout(timer)
    if (!motion.matches || document.hidden) return
    timer = window.setTimeout(
      () => {
        if (!burst) {
          const inset = 16 + Math.random() * 23
          const x = compact ? 13 + Math.random() * 8 : Math.random() < 0.5 ? width - inset : inset
          const y = compact ? 13 + Math.random() * 7 : 8 + Math.random() * 13
          burst = new Nova(x, y, elapsed, (compact ? 14 : 18) + Math.random() * 7, 'click', rng)
          wake()
        }
        schedule()
      },
      first ? 1500 + Math.random() * 1500 : 5500 + Math.random() * 4900,
    )
  }
  function reset() {
    cancelAnimationFrame(frame)
    frame = last = pointer.weight = 0
    burst = undefined
    paint()
    schedule(true)
  }
  link.addEventListener(
    'pointerenter',
    (e) => {
      move(e)
      light()
    },
    options,
  )
  link.addEventListener('pointermove', move, options)
  link.addEventListener(
    'pointerleave',
    () => {
      pointer.weight = 0
      wake()
    },
    options,
  )
  link.addEventListener('focus', light, options)
  motion.addEventListener('change', reset, options)
  document.addEventListener('visibilitychange', reset, options)
  reset()
  return () => {
    events.abort()
    window.clearTimeout(timer)
    cancelAnimationFrame(frame)
  }
}
