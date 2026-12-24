import { clouds, generator, fade } from './galaxy'
import { Nova } from './Sky'

// A minute dust lane in the button's own coordinates. The text sits in the dark gap.
function field(width: number, height: number) {
  const scale = 3
  const plate = document.createElement('canvas')
  plate.width = width * scale
  plate.height = height * scale
  const g = plate.getContext('2d')!
  const pixels = g.createImageData(plate.width, plate.height)
  const rng = generator(9367)
  for (let i = 0; i < plate.width * plate.height; i++) {
    const u = (i % plate.width) / plate.width,
      v = Math.floor(i / plate.width) / plate.height
    const right = u > 0.5,
      side = right ? 1 - u : u
    const x = (side * width) / height
    const y = (right ? v : 1 - v) - 0.97 + 0.8 * x - 0.24 * x * x
    const haze = clouds(2.8 * x + 7, 3 * y + (right ? 1 : 13))
    const r = y + haze * 0.24
    const grain = clouds(6 * x, 15 * y + 2 * haze)
    const brightness = Math.max(0, 0.75 + haze * 0.69 + grain * 0.58 + rng() * 0.36)
    const light =
      (1 - fade((side - 0.035) / 0.34)) *
      (0.36 * Math.exp(-r * r * 5) + 0.79 * Math.exp(-Math.abs(r) * 13)) *
      brightness
    pixels.data[4 * i] = 10 + (right ? 134 : 71) * light + 42 * light * light
    pixels.data[4 * i + 1] = 13 + (right ? 97 : 131) * light + 33 * light * light
    pixels.data[4 * i + 2] = 25 + 193 * light + 14 * haze
    pixels.data[4 * i + 3] = 255
  }
  g.putImageData(pixels, 0, 0)
  return plate
}

export function donationSky(link: HTMLAnchorElement, canvas: HTMLCanvasElement, compact: boolean) {
  const width = compact ? 34 : 158,
    height = compact ? 34 : 38
  const bg = field(width, height)
  canvas.width = bg.width
  canvas.height = bg.height
  const ctx = canvas.getContext('2d')!
  ctx.scale(3, 3)
  const rng = generator(4079)
  const stars = Array.from({ length: compact ? 38 : 167 }, () => ({
    x: rng() * width,
    y: rng() * height,
    phase: rng() * 6.28,
    size: 0.14 + rng() ** 5 * 0.68,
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
  function gleam(x: number, y: number, r: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(0.18)
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2)
    gradient.addColorStop(0, '#fff')
    gradient.addColorStop(0.14, '#bcdfff9c')
    gradient.addColorStop(1, '#6676ff00')
    ctx.fillStyle = gradient
    ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4)
    ctx.fillStyle = '#fff9ed'
    ctx.beginPath()
    ctx.moveTo(0, -r)
    for (let i = 0; i < 4; i++) {
      ctx.quadraticCurveTo(0.07 * r, -0.07 * r, r, 0)
      ctx.rotate(Math.PI / 2)
    }
    ctx.fill()
    ctx.restore()
  }
  function paint() {
    ctx.drawImage(bg, 0, 0, width, height)
    ctx.fillStyle = '#fff'
    for (const star of stars) {
      const dx = star.x - pointer.x,
        dy = star.y - pointer.y
      const d = Math.hypot(dx, dy)
      const pull = (pointer.weight * fade(1 - d / 24) * 6) / Math.max(1, d)
      ctx.globalAlpha =
        (0.68 + 0.32 * Math.sin(elapsed * 2.7 + star.phase)) *
        (compact || Math.abs(star.x - width / 2) > 34 ? 1 : 0.23)
      ctx.beginPath()
      ctx.arc(star.x + dx * pull, star.y + dy * pull, star.size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    if (compact) gleam(17, 17, 9 + Math.sin(3 * elapsed))
    else {
      gleam(24, 14, 4.3 + Math.sin(3 * elapsed))
      gleam(width - 29, 25, 3.5 + Math.sin(3 * elapsed + 2))
      gleam(width - 16, 11, 1.9)
    }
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
  function reset() {
    cancelAnimationFrame(frame)
    frame = last = pointer.weight = 0
    burst = undefined
    paint()
    wake()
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
    cancelAnimationFrame(frame)
  }
}
