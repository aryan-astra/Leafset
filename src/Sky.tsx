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
  canvas.width = Math.round(width * density)
  canvas.height = Math.round(height * density)
  const cols = Math.ceil(canvas.width * 1.18),
    rows = Math.ceil(canvas.height * 1.23)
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
    const taper = fade((end + width * 0.155 - x) / (width * 0.155))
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
  // Bake the fine-grained dust once, then advect two overlapping exposures
  // along the same ellipse. Reset each exposure only at zero opacity.
  const plate = document.createElement('canvas')
  plate.width = cols
  plate.height = rows
  const gas = plate.getContext('2d')!
  gas.putImageData(image, 0, 0)
  gas.fillStyle = '#fbf3e6'
  for (const star of points) {
    gas.globalAlpha = star.light
    gas.fillRect(star.x * density, star.y * density, star.size * density, star.size * density)
  }
  const mask = context.createLinearGradient((end - width * 0.155) * density, 0, end * density, 0)
  mask.addColorStop(0, '#000')
  mask.addColorStop(1, 'transparent')
  function exposure(progress: number, alpha: number) {
    if (alpha <= 0) return
    context.save()
    context.globalAlpha = alpha
    context.translate(cx * density, cy * density)
    context.scale(rx, ry)
    context.rotate(progress * 0.196)
    context.scale(1 / rx, 1 / ry)
    context.drawImage(plate, -cx * density, -cy * density)
    context.restore()
  }
  const sky: Star[] = []
  for (let i = 0; i < Math.max(280, (width * height) / 870); i++) {
    const x = rng() * width,
      y = rng() * height
    const near = Math.exp(-Math.abs(lane(x, y)) * 0.75)
    const magnitude = rng() ** 6
    sky.push({
      x,
      y,
      size: 0.48 + magnitude * (1.1 + near * 0.68),
      light: (0.26 + 0.44 * rng()) * (0.75 + near * 0.25),
      phase: rng() * Math.PI * 2,
    })
  }
  const embers = generator(Math.floor(Math.random() * 2 ** 32))
  let next = 1.4,
    index = 0
  const bursts: Nova[] = []
  return (seconds: number, pointer: Pointer) => {
    const phase = (seconds / 17 + 0.5) % 1
    const weight = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase)
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.globalCompositeOperation = 'lighter'
    exposure(phase, weight)
    exposure((phase + 0.5) % 1, 1 - weight)
    context.globalCompositeOperation = 'destination-in'
    context.fillStyle = mask
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.globalCompositeOperation = 'source-over'
    dust.clearRect(0, 0, width, height)
    dust.fillStyle = '#fffaf1'
    for (const star of sky) {
      const { x, phase, light, size } = star
      const y = (star.y - ((seconds * (1.5 + size * 2.7)) % height) + height) % height
      const dx = x - pointer.x,
        dy = y - pointer.y
      const depth = pointer.weight * Math.max(0, 1 - (dx * dx + dy * dy) / 28000) ** 2
      const twinkle = 0.86 + 0.14 * Math.sin(seconds * (0.4 + size * 0.3) + phase)
      dust.globalAlpha = light * twinkle * Math.min(1, Math.min(y, height - y) / 20) * (1 + 0.18 * depth)
      // Less than three pixels of displacement, even for the nearest stars.
      const offset = 0.022 * depth * size
      const left = x + dx * offset,
        top = y + dy * offset
      if (size < 1.25) dust.fillRect(left, top, size, size)
      else {
        dust.beginPath()
        dust.arc(left, top, size * 0.5, 0, Math.PI * 2)
        dust.fill()
      }
    }
    dust.globalAlpha = 1
    if (seconds >= next) {
      const big = index % 3 === 1
      const angle = (index % 3 === 2 ? 0.94 : 0.32) + embers() * 0.32
      const x = cx - rx * Math.cos(angle),
        y = cy + ry * Math.sin(angle)
      const radius = Math.min(width * 0.11, height * 0.09) * (big ? 0.92 : 0.28 + embers() * 0.28)
      bursts.push(new Nova(x, y, seconds, radius, big, embers))
      index++
      next = seconds + 3.9 + embers() * 2.1
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      if (!bursts[i].paint(dust, seconds)) bursts.splice(i, 1)
    }
  }
}
type Pointer = { x: number; y: number; weight: number }

// A short blue-white peak and a much slower, asymmetric envelope of cooling dust.
// The plume is synthesized once per event. Its fragments expand and fade together.
class Nova {
  plume = document.createElement('canvas')
  constructor(
    private x: number,
    private y: number,
    private born: number,
    private radius: number,
    private big: boolean,
    rng: () => number,
  ) {
    const side = 144
    this.plume.width = this.plume.height = side
    const ctx = this.plume.getContext('2d')!
    const pixels = ctx.createImageData(side, side)
    const offset = rng() * 183
    for (let i = 0; i < side * side; i++) {
      const u = ((i % side) - 72) / 72,
        v = (Math.floor(i / side) - 72) / 72
      const r = Math.hypot(u, v)
      if (r > 1) continue
      const w = clouds(3 * u + offset, 3 * v)
      const d = r + w * 0.21
      const edge = Math.exp(-Math.abs(d - 0.58) * 15)
      const brightness =
        Math.max(0, 0.62 + clouds(6 * u + w, 6 * v + offset)) * (1 - fade((r - 0.66) / 0.34))
      const warm = fade((d - 0.34) * 3)
      pixels.data[i * 4] = 151 + warm * 104
      pixels.data[i * 4 + 1] = 195 - warm * 13
      pixels.data[i * 4 + 2] = 255 - warm * 127
      pixels.data[i * 4 + 3] = Math.min(175, (edge * 140 + 35) * brightness)
    }
    ctx.putImageData(pixels, 0, 0)
  }
  paint(ctx: CanvasRenderingContext2D, seconds: number) {
    const age = seconds - this.born
    const t = age / (this.big ? 5.3 : 3.5)
    if (t > 1) return false
    const x = this.x,
      y = this.y - age * 5
    const peak = fade(age / 0.36) * Math.exp(-Math.max(0, age - 0.36) * (this.big ? 1.28 : 2.15))
    const width = this.radius * (0.05 + 0.95 * Math.pow(t, 0.59))
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = fade(age / 0.58) * (1 - fade((t - 0.12) / 0.88)) * (this.big ? 0.74 : 0.5)
    ctx.drawImage(this.plume, x - width, y - width, width * 2, width * 2)
    const glowSize = this.radius * (0.26 + 0.72 * peak)
    const glow = ctx.createRadialGradient(x, y, 0, x, y, glowSize)
    glow.addColorStop(0, '#fff')
    glow.addColorStop(0.035, '#fffef5')
    glow.addColorStop(0.085, '#e4eeff9c')
    glow.addColorStop(0.24, '#bbd6ff48')
    glow.addColorStop(0.51, '#b2cefd17')
    glow.addColorStop(1, '#afcfff00')
    ctx.globalAlpha = peak
    ctx.fillStyle = glow
    ctx.fillRect(x - glowSize, y - glowSize, glowSize * 2, glowSize * 2)
    ctx.restore()
    return true
  }
}
export function Sky() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current!,
      [sky, stars] = root.querySelectorAll('canvas')
    const title = root.parentElement!.querySelector('h1')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const pointer = { x: 0, y: 0, weight: 0 }
    const target = { ...pointer }
    let frame = 0,
      last = 0,
      clock = 0,
      draw: ReturnType<typeof render>
    function animate(now: number) {
      if (document.hidden || !draw) return
      if (reduced.matches) {
        draw(0, { x: 0, y: 0, weight: 0 })
        return
      }
      const dt = now - last
      if (dt >= 1000 / 36) {
        clock += Math.min(90, dt) / 1000
        const ease = 1 - Math.exp(-dt / 210)
        pointer.x = mix(pointer.x, target.x, ease)
        pointer.y = mix(pointer.y, target.y, ease)
        pointer.weight = mix(pointer.weight, target.weight, ease)
        draw(clock, pointer)
        last = now
      }
      frame = requestAnimationFrame(animate)
    }
    function resize() {
      cancelAnimationFrame(frame)
      if (document.hidden) return
      frame = requestAnimationFrame(() => {
        draw = render(sky, stars, title)
        clock = 0
        last = performance.now() - 30
        animate(performance.now())
      })
    }
    function move(e: PointerEvent) {
      if (reduced.matches) return
      target.x = e.clientX
      target.y = e.clientY
      if (!pointer.weight) {
        pointer.x = target.x
        pointer.y = target.y
      }
      target.weight = 1
    }
    function leave() {
      target.weight = 0
    }
    const observer = new ResizeObserver(resize)
    observer.observe(root)
    observer.observe(title)
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    window.addEventListener('blur', leave)
    document.addEventListener('visibilitychange', resize)
    reduced.addEventListener('change', resize)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      window.removeEventListener('blur', leave)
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
