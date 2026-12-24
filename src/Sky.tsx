import { useEffect, useRef } from 'react'

const fade = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
const random = generator(1643)
const field = Float32Array.from({ length: 256 * 256 }, () => random() - 0.5)
function noise(x: number, y: number) {
  const a = Math.floor(x),
    b = Math.floor(y),
    u = fade(x - a),
    v = fade(y - b)
  const i = a & 255,
    j = (a + 1) & 255,
    k = (b & 255) << 8,
    l = ((b + 1) & 255) << 8
  return mix(mix(field[k + i], field[k + j], u), mix(field[l + i], field[l + j], u), v)
}
function clouds(x: number, y: number) {
  let f = 0,
    amp = 1
  for (let i = 0; i < 6; i++) {
    f += noise(x, y) * amp
    const next = x * 1.75 - y * 1.05 + 31
    y = x * 1.05 + y * 1.75 + 16
    x = next
    amp *= 0.65
  }
  return f
}

type Star = { x: number; y: number; size: number; light: number; phase: number }
type Encounter = { x: number; y: number; time: number }
// Project the cloud onto an ellipse, keeping the far rim clear of the controls.
function render(canvas: HTMLCanvasElement, stars: HTMLCanvasElement, title: HTMLElement) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight
  if (!width || !height) return
  const mobile = width < 700
  const right = (width + title.offsetWidth) / 2
  const end = Math.min(width * (mobile ? 0.98 : 0.88), right + width * (mobile ? 0.03 : 0.085))
  const cx = end * 1.07,
    cy = -height * 0.1
  const rx = cx - width * (mobile ? 0.035 : 0.12),
    ry = height * (mobile ? 1.03 : 0.995)
  const lightEnd = Math.min(width * 0.62, right - 15)
  const density = Math.min(1, Math.sqrt(980000 / (width * height)))
  const cols = (canvas.width = Math.round(width * density)),
    rows = (canvas.height = Math.round(height * density))
  const context = canvas.getContext('2d')!,
    image = context.createImageData(cols, rows)
  const rng = generator(72943)
  const spread = Math.min(width * 0.125, height * 0.128)
  const lane = (x: number, y: number) => {
    const u = (x - cx) / rx,
      v = (y - cy) / ry
    return (u * u + v * v - 1) / (2 * spread * Math.sqrt((u / rx) ** 2 + (v / ry) ** 2))
  }
  const points: Star[] = []
  const scale = Math.min(devicePixelRatio, 2)
  stars.width = Math.round(width * scale)
  stars.height = Math.round(height * scale)
  const dust = stars.getContext('2d')!
  dust.scale(scale, scale)
  for (let i = 0; i < cols; i++) {
    const x = i / density,
      t = x / width
    const taper = fade((end - x) / (width * 0.16))
    if (taper === 0) break
    const tint = fade((lightEnd - x) / (width * 0.24))
    const a = x / spread
    const core = 0.23 + 0.77 * fade(Math.abs(t - 0.49) * 5.8)
    for (let j = 0; j < rows; j++) {
      const y = j / density
      const v = lane(x, y)
      if (Math.abs(v) > 3.1) continue
      const b = v + 0.46 * noise(a * 1.6 + 3, v * 0.8 + 12) + 0.13 * noise(a * 3.5, v * 3)
      const haze = clouds((a + (y / spread) * 0.57) * 1.7 + 17, b * 2.4 + 1)
      const ridge = b + 0.28 * haze
      const wide = Math.exp(-b * b * 0.78)
      const band = Math.exp(-ridge * ridge * 3.1)
      const vein = clouds(a * 3.4 + 13, b * 7.2 + haze)
      const glint = Math.exp(-Math.abs(ridge) * 3.9)
      const grain = rng() + rng() - 1
      const strength = core * taper * Math.max(0, 0.95 + haze * 0.78 + vein * 0.36 + grain * 0.49)
      const ash = (wide * 9 + band * 18 + glint * 24) * strength
      const cool = (wide * 25 + band * 16) * strength * tint * (1 - fade((y / height - 0.41) / 0.37))
      const p = 4 * (j * cols + i)
      image.data[p] = ash * 1.09 + cool * 0.14
      image.data[p + 1] = ash * 1.02 + cool * 0.55
      image.data[p + 2] = ash * 0.94 + cool * 1.15
      image.data[p + 3] = 255
      if (rng() < strength * (0.045 * band + 0.008 * wide)) {
        points.push({
          x,
          y,
          size: (0.32 + 0.88 * rng() ** 4) / density,
          light: 0.16 + 0.54 * rng() ** 3,
          phase: rng() * Math.PI * 2,
        })
      }
    }
  }
  context.putImageData(image, 0, 0)
  // Sparse, sharply resolved stars beyond the dense central dust lane.
  for (let i = 0; i < (width * height) / 1550; i++) {
    const x = rng() * width,
      y = rng() * height
    const distance = Math.abs(lane(x, y))
    const opacity = fade((end - x) / (0.14 * width)) * Math.exp(-distance * 0.46)
    if (opacity < 0.025) continue
    const r = 0.35 + 1.1 * rng() ** 5
    points.push({
      x,
      y,
      size: 2 * r,
      light: opacity * (0.25 + rng() * 0.73),
      phase: rng() * Math.PI * 2,
    })
  }

  // Remap just the patch of gas passing the pointer. Keep the original pixels
  // immutable so long interactions never blur or permanently erode the lane.
  const reach = Math.min(154, width * 0.22, height * 0.23)
  const radius = Math.ceil(reach * density)
  const patch = context.createImageData(2 * radius, 2 * radius)
  const source = new Uint32Array(image.data.buffer),
    dest = new Uint32Array(patch.data.buffer)
  let last: { left: number; top: number } | undefined
  function warp(x: number, y: number, force: number) {
    const left = Math.round(x * density) - radius,
      top = Math.round(y * density) - radius
    if (last) context.putImageData(image, 0, 0, last.left, last.top, radius * 2, radius * 2)
    last = undefined
    if (force < 0.002) return
    for (let j = -radius; j < radius; j++) {
      const row = top + j + radius
      for (let i = -radius; i < radius; i++) {
        const col = left + i + radius
        const a = force * Math.max(0, 1 - (i * i + j * j) / (radius * radius)) ** 3
        const sx = Math.min(cols - 1, Math.max(0, col + Math.round(a * (j + i * 0.44))))
        const sy = Math.min(rows - 1, Math.max(0, row + Math.round(a * (j * 0.44 - i))))
        dest[(j + radius) * 2 * radius + i + radius] = source[sy * cols + sx]
      }
    }
    context.putImageData(patch, left, top)
    last = { left, top }
  }
  return (clock: number, event?: Encounter) => {
    dust.clearRect(0, 0, width, height)
    const age = event ? (clock - event.time) / 1000 : 5
    const gather = fade(age / 0.48) * (1 - fade((age - 0.48) / 0.54))
    const spiral = fade((age - 0.42) / 0.74) * (1 - fade((age - 1.18) / 2.35))
    const release = 1 - fade((age - 1.12) / 2.4)
    const px = event?.x ?? 0,
      py = event?.y ?? 0
    if (event || last) warp(px, py, 0.56 * gather + 0.32 * spiral)
    let densityAtCore = 0
    dust.fillStyle = '#fff7eb'
    const tick = clock * 0.00029,
      drift = Math.sin(tick),
      cross = Math.cos(tick)
    for (const star of points) {
      const { phase, light, size } = star
      let x = star.x + Math.sin(phase + drift) * size * 4,
        y = star.y + Math.cos(phase + cross) * size * 4
      let alpha = light * (0.85 + 0.15 * Math.sin(phase + tick * 3))
      const dx = x - px,
        dy = y - py,
        dist2 = dx * dx + dy * dy
      if (release && dist2 < reach * reach) {
        const t = Math.sqrt(dist2) / reach
        const pull = 1 - fade((t - 0.26) / 0.74)
        const angle = pull * (gather * 1.8 + spiral * (4 + phase * 0.45 + drift))
        const r =
          (1 - gather * pull) * Math.sqrt(dist2) +
          spiral * pull * (0.23 + 0.13 * Math.sin(phase)) * reach
        const bearing = Math.atan2(dy, dx) + angle
        x = px + Math.cos(bearing) * r
        y = py + Math.sin(bearing) * r
        alpha *= 1 + pull * (gather + spiral * 1.6)
        if (t < 0.33) densityAtCore += light
      }
      dust.globalAlpha = Math.min(1, alpha)
      if (size > 1.35) {
        dust.beginPath()
        dust.arc(x, y, size * 0.5, 0, Math.PI * 2)
        dust.fill()
      } else dust.fillRect(x - size * 0.5, y - size * 0.5, size, size)
    }
    const flare =
      fade((age - 0.25) / 0.22) * (1 - fade((age - 0.47) / 0.72)) * Math.min(1, densityAtCore / 5)
    if (flare > 0.001) {
      const glow = dust.createRadialGradient(px, py, 0, px, py, 42)
      glow.addColorStop(0, '#fff')
      glow.addColorStop(0.055, '#fffff4')
      glow.addColorStop(0.2, '#e8efff70')
      glow.addColorStop(1, '#ffffff00')
      dust.globalAlpha = flare
      dust.fillStyle = glow
      dust.fillRect(px - 42, py - 42, 84, 84)
      dust.fillRect(px - 26, py - 0.45, 52, 0.9)
      dust.fillRect(px - 0.45, py - 26, 0.9, 52)
    }
  }
}
export function Sky() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current!,
      [sky, stars] = root.querySelectorAll('canvas')
    const title = root.parentElement!.querySelector('h1')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0,
      last = 0,
      encounter: Encounter | undefined,
      draw: ReturnType<typeof render>
    function animate(now: number) {
      if (!draw || document.hidden) return
      if (reduced.matches) {
        draw(0)
        return
      }
      if (now - last >= 1000 / (encounter ? 48 : 16)) {
        if (encounter && now - encounter.time > 3600) encounter = undefined
        draw(now, encounter)
        last = now
      }
      frame = requestAnimationFrame(animate)
    }
    function resize() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        encounter = undefined
        draw = render(sky, stars, title)
        last = -Infinity
        animate(performance.now())
      })
    }
    function move(e: PointerEvent) {
      if (reduced.matches) return
      const bounds = sky.getBoundingClientRect()
      const x = e.clientX - bounds.left,
        y = e.clientY - bounds.top,
        time = performance.now()
      if (encounter && time - encounter.time < 230) {
        encounter.x = mix(encounter.x, x, 0.55)
        encounter.y = mix(encounter.y, y, 0.55)
      } else if (
        !encounter ||
        time - encounter.time > 1100 ||
        Math.hypot(x - encounter.x, y - encounter.y) > 68
      ) {
        encounter = { x, y, time }
      }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(root)
    observer.observe(title)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', move, { passive: true })
    document.addEventListener('visibilitychange', resize)
    reduced.addEventListener('change', resize)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      document.removeEventListener('visibilitychange', resize)
      reduced.removeEventListener('change', resize)
    }
  }, [])
  return (
    <div className="sky" ref={ref} aria-hidden="true">
      <canvas />
      <canvas />
    </div>
  )
}
