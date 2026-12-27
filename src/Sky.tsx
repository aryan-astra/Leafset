import { useEffect, useRef } from 'react'

import {
  fade,
  mix,
  generator,
  clouds,
  geometry,
  starScale,
  distance,
  displaceGas,
  rasterize,
  type Star,
  type Orbit,
} from './galaxy'
function render(
  canvas: HTMLCanvasElement,
  stars: HTMLCanvasElement,
  orbit: Orbit,
  texture: ReturnType<typeof rasterize>,
  clicks: Nova[],
) {
  const { width, height, density, cx, cy, rx, ry, end } = orbit
  const lane = distance(orbit),
    rng = generator(71943)
  const { image, points } = texture,
    cols = image.width,
    rows = image.height
  const context = canvas.getContext('2d')!
  canvas.width = Math.round(width * density)
  canvas.height = Math.round(height * density)
  const scale = starScale(width, height, devicePixelRatio)
  stars.width = Math.round(width * scale)
  stars.height = Math.round(height * scale)
  const dust = stars.getContext('2d')!
  dust.scale(stars.width / width, stars.height / height)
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
  const focus = Math.min(119, width * 0.22)
  const radius = focus * density
  const fog = document.createElement('canvas')
  fog.width = fog.height = Math.ceil(radius) * 2 + 2
  const cloud = fog.getContext('2d')!
  const patch = cloud.createImageData(fog.width, fog.height)
  const cell = 96
  const dustGrid = new Map<number, Map<number, Star[]>>()
  for (const point of points) {
    const i = Math.floor(point.x / cell),
      j = Math.floor(point.y / cell)
    let column = dustGrid.get(i)
    if (!column) dustGrid.set(i, (column = new Map()))
    let bucket = column.get(j)
    if (!bucket) column.set(j, (bucket = []))
    bucket.push(point)
  }
  const mask = context.createLinearGradient((end - width * 0.155) * density, 0, end * density, 0)
  mask.addColorStop(0, '#000')
  mask.addColorStop(1, 'transparent')
  function exposure(progress: number, alpha: number, pointer: Pointer) {
    if (alpha <= 0) return
    const angle = progress * 0.196
    function drawPlate() {
      context.save()
      context.globalAlpha = alpha
      context.translate(cx * density, cy * density)
      context.scale(rx, ry)
      context.rotate(angle)
      context.scale(1 / rx, 1 / ry)
      context.drawImage(plate, -cx * density, -cy * density)
      context.restore()
    }
    if (pointer.weight < 0.004 || pointer.x - focus >= end) {
      drawPlate()
      return
    }
    const area = new Path2D()
    const px = pointer.x * density,
      py = pointer.y * density
    area.arc(px, py, radius, 0, Math.PI * 2)
    const outside = new Path2D(area)
    outside.rect(0, 0, canvas.width, canvas.height)
    context.save()
    context.clip(outside, 'evenodd')
    drawPlate()
    context.restore()
    context.save()
    context.clip(area)
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const dx = pointer.x - cx,
      dy = pointer.y - cy
    const h = rx / ry,
      v = ry / rx
    const fromX = cx + dx * cos + dy * h * sin
    const fromY = cy - dx * v * sin + dy * cos
    const left = Math.floor(px - radius),
      top = Math.floor(py - radius)
    displaceGas(
      image,
      patch,
      radius,
      pointer.weight,
      { x: px - left, y: py - top },
      {
        x: fromX * density,
        y: fromY * density,
        cos,
        sinX: h * sin,
        sinY: v * sin,
      },
    )
    cloud.putImageData(patch, 0, 0)
    context.globalAlpha = alpha
    context.drawImage(fog, left, top)
    const reach = (focus + 2) * Math.max(h, v)
    context.fillStyle = '#fbf3e6'
    for (let i = Math.floor((fromX - reach) / cell); i <= Math.floor((fromX + reach) / cell); i++) {
      for (let j = Math.floor((fromY - reach) / cell); j <= Math.floor((fromY + reach) / cell); j++) {
        for (const star of dustGrid.get(i)?.get(j) ?? []) {
          const sx = star.x - cx,
            sy = star.y - cy
          const x = cx + sx * cos - sy * h * sin
          const y = cy + sx * v * sin + sy * cos
          const dx = x - pointer.x,
            dy = y - pointer.y
          if (dx * dx + dy * dy > (focus + 2) ** 2) continue
          const offset = push(dx, dy, focus, pointer.weight)
          context.globalAlpha = alpha * star.light
          context.fillRect(
            (x + dx * offset) * density,
            (y + dy * offset) * density,
            star.size * density,
            star.size * density,
          )
        }
      }
    }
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
  return (seconds: number, pointer: Pointer, resting = false) => {
    const phase = (seconds / 17 + 0.5) % 1
    const weight = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase)
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.globalCompositeOperation = 'lighter'
    exposure(phase, weight, pointer)
    exposure((phase + 0.5) % 1, 1 - weight, pointer)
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
      const twinkle = 0.86 + 0.14 * Math.sin(seconds * (0.4 + size * 0.3) + phase)
      dust.globalAlpha = light * twinkle * Math.min(1, Math.min(y, height - y) / 20)
      const offset = push(dx, dy, focus, pointer.weight)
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
    if (!seconds) {
      bursts.length = 0
      next = 1.4
      index = 0
    }
    if (!resting && seconds >= next) {
      const big = index % 3 === 1
      const angle = (index % 3 === 2 ? 0.94 : 0.32) + embers() * 0.32
      const x = cx - rx * Math.cos(angle),
        y = cy + ry * Math.sin(angle)
      const radius = Math.min(width * 0.11, height * 0.09) * (big ? 0.92 : 0.28 + embers() * 0.28)
      bursts.push(new Nova(x, y, seconds, radius, big ? 'major' : 'minor', embers))
      index++
      next = seconds + 3.9 + embers() * 2.1
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      if (!bursts[i].paint(dust, seconds, pointer)) bursts.splice(i, 1)
    }
    if (seconds) {
      const now = performance.now() / 1000
      for (let i = clicks.length - 1; i >= 0; i--) {
        if (!clicks[i].paint(dust, now, pointer)) clicks.splice(i, 1)
      }
    }
    return bursts.length > 0 || clicks.length > 0
  }
}
type Pointer = { x: number; y: number; weight: number }

function push(x: number, y: number, radius: number, weight: number) {
  const distanceSquared = x * x + y * y
  if (!weight || distanceSquared >= radius * radius) return 0
  const distance = Math.sqrt(distanceSquared)
  return (weight * radius * 0.27 * fade(1 - distance / radius)) / Math.max(1, distance)
}

// A short blue-white peak and a much slower, asymmetric envelope of cooling dust.
// The plume is synthesized once per event. Its fragments expand and fade together.
export class Nova {
  private plume = document.createElement('canvas')
  private pixels: ImageData
  private bent?: { surface: CanvasRenderingContext2D; patch: ImageData }
  private movedAt?: number
  private lifetime: number
  private tilt: number
  private asymmetry: number
  constructor(
    private x: number,
    private y: number,
    private born: number,
    private radius: number,
    private kind: 'major' | 'minor' | 'click',
    rng: () => number,
  ) {
    const click = kind === 'click'
    this.lifetime = click ? 1.75 + 0.55 * rng() : kind === 'major' ? 5.3 : 3.5
    this.tilt = click ? rng() * Math.PI * 2 : 0
    this.asymmetry = click ? rng() * 0.25 : 0
    const side = click ? 86 : 144
    const half = side / 2
    this.plume.width = this.plume.height = side
    const ctx = this.plume.getContext('2d')!
    const pixels = ctx.createImageData(side, side)
    const offset = rng() * 183
    const shell = click ? 0.44 + 0.17 * rng() : 0.58
    const heat = click ? 0.78 + 0.44 * rng() : 1
    for (let i = 0; i < side * side; i++) {
      const u = ((i % side) - half) / half,
        v = (Math.floor(i / side) - half) / half
      const r = Math.hypot(u, v)
      if (r > 1) continue
      const w = clouds(3 * u + offset, 3 * v)
      const d = r + w * 0.21
      const edge = Math.exp(-Math.abs(d - shell + this.asymmetry * u) * 15)
      const brightness =
        Math.max(0, 0.62 + clouds(6 * u + w, 6 * v + offset)) * (1 - fade((r - 0.66) / 0.34))
      const warm = fade((d - 0.34) * 3 * heat)
      pixels.data[i * 4] = 151 + warm * 104
      pixels.data[i * 4 + 1] = 195 - warm * 13
      pixels.data[i * 4 + 2] = 255 - warm * 127
      pixels.data[i * 4 + 3] = Math.min(175, (edge * 140 + 35) * brightness)
    }
    this.pixels = pixels
    ctx.putImageData(pixels, 0, 0)
  }
  move(x: number, y: number, now: number) {
    if (this.movedAt === undefined && Math.hypot(x - this.x, y - this.y) > 2) this.movedAt = now
  }
  private bend(dx: number, dy: number, reach: number, width: number, strength: number) {
    if (!this.bent) {
      const canvas = document.createElement('canvas')
      const size = this.pixels.width + 2 * Math.ceil(this.pixels.width * 0.24)
      canvas.width = canvas.height = size
      const surface = canvas.getContext('2d')!
      this.bent = { surface, patch: surface.createImageData(size, size) }
    }
    const { surface, patch } = this.bent
    // Map the cursor into the rotating, flattened shell before displacing its gas.
    const cos = Math.cos(this.tilt),
      sin = Math.sin(this.tilt)
    const unit = this.pixels.width / (2 * width)
    const center = {
      x: patch.width / 2 + (dx * cos + dy * sin) * unit,
      y: patch.height / 2 + ((dy * cos - dx * sin) * unit) / (1 - this.asymmetry),
    }
    displaceGas(this.pixels, patch, reach * unit, strength, center)
    surface.putImageData(patch, 0, 0)
    return surface.canvas
  }
  paint(ctx: CanvasRenderingContext2D, seconds: number, pointer: Pointer) {
    const age = seconds - this.born
    const click = this.kind === 'click'
    const big = this.kind === 'major'
    const t = age / this.lifetime
    if (t > 1) return false
    const x = this.x,
      y = this.y - age * (click ? 1.8 : 5)
    const ignition = click ? 0.13 : 0.36
    const peak =
      fade(age / ignition) * Math.exp(-Math.max(0, age - ignition) * (click ? 5.8 : big ? 1.28 : 2.15))
    const width = this.radius * (0.05 + 0.95 * Math.pow(Math.max(0, t), 0.59))
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha =
      fade(age / (click ? 0.27 : 0.58)) *
      (1 - fade((t - 0.12) / 0.88)) *
      (click ? 0.84 : big ? 0.74 : 0.5)
    // Keep ignition anchored. A click at rest should never repel its own flash.
    const dx = pointer.x - x,
      dy = pointer.y - y
    const reach = Math.min(112, width * 2.6)
    const moved = click ? (this.movedAt === undefined ? 0 : fade((seconds - this.movedAt) / 0.14)) : 1
    const strength = pointer.weight * moved * fade((age - ignition) / (click ? 0.32 : 0.56))
    let shell = this.plume
    let glowShift = 0
    if (strength > 0.004 && dx * dx + dy * dy < (reach + width) ** 2) {
      shell = this.bend(dx, dy, reach, width, strength)
      const falloff = Math.max(0, 1 - (dx * dx + dy * dy) / (reach * reach))
      glowShift = 0.68 * strength * falloff ** 4
    }
    const extent = (width * shell.width) / this.pixels.width
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(this.tilt)
    ctx.scale(1, 1 - this.asymmetry)
    ctx.drawImage(shell, -extent, -extent, extent * 2, extent * 2)
    ctx.restore()
    ctx.translate(-dx * glowShift, -dy * glowShift)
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
    const clicks: Nova[] = []
    const impacts = generator(Math.floor(Math.random() * 2 ** 32))
    const pointer = { x: 0, y: 0, weight: 0 }
    const target = { ...pointer }
    const idleDelay = 8000
    let worker: Worker | undefined,
      resizeFrame = 0,
      layout = ''
    let frame = 0,
      last = 0,
      restAt = 0,
      clock = 0,
      draw: ReturnType<typeof render>
    function animate(now: number) {
      frame = 0
      if (document.hidden || !draw) return
      if (reduced.matches) {
        clicks.length = 0
        clock = 0
        draw(0, { x: 0, y: 0, weight: 0 })
        return
      }
      const dt = now - last
      if (dt >= 1000 / 36) {
        // Finish any live plumes, then stop scheduling frames until the next interaction.
        const resting = now >= restAt
        clock += (resting ? dt : Math.min(90, dt)) / 1000
        const follow = 1 - Math.exp(-dt / 38)
        pointer.x = mix(pointer.x, target.x, follow)
        pointer.y = mix(pointer.y, target.y, follow)
        pointer.weight = mix(pointer.weight, target.weight, 1 - Math.exp(-dt / 130))
        const glowing = draw(clock, pointer, resting)
        last = now
        if (resting && !glowing) return
      }
      frame = requestAnimationFrame(animate)
    }
    function resume() {
      cancelAnimationFrame(frame)
      const now = performance.now()
      restAt = now + idleDelay
      last = now - 30
      animate(now)
    }
    function wake() {
      if (!draw || reduced.matches || document.hidden) return
      if (!frame) resume()
      else restAt = performance.now() + idleDelay
    }
    function stopWorker() {
      worker?.terminate()
      worker = undefined
    }
    function resize() {
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        const width = sky.clientWidth,
          height = sky.clientHeight
        const key = [width, height, title.offsetWidth, devicePixelRatio].join('/')
        if (!width || !height || key === layout) return
        layout = key
        stopWorker()
        const orbit = geometry(width, height, title.offsetWidth)
        function ready(data: ReturnType<typeof rasterize>) {
          if (layout !== key) return
          stopWorker()
          draw = render(sky, stars, orbit, data, clicks)
          clock = 0
          resume()
          root.classList.add('lit')
        }
        try {
          worker = new Worker(new URL('./galaxy.worker.ts', import.meta.url), { type: 'module' })
          worker.onmessage = ({ data }) => ready(data)
          worker.onerror = () => ready(rasterize(orbit))
          worker.postMessage(orbit)
        } catch {
          ready(rasterize(orbit))
        }
      })
    }
    function move(e: PointerEvent) {
      if (reduced.matches || e.pointerType === 'touch') return
      const box = root.getBoundingClientRect()
      target.x = e.clientX - box.left
      target.y = e.clientY - box.top
      const now = performance.now() / 1000
      for (const nova of clicks) nova.move(target.x, target.y, now)
      if (!pointer.weight) {
        pointer.x = target.x
        pointer.y = target.y
      }
      target.weight = 1
      wake()
    }
    function leave() {
      if (!target.weight) return
      target.weight = 0
      wake()
    }
    function click(e: MouseEvent) {
      if (reduced.matches || e.detail === 0) return
      const box = root.getBoundingClientRect()
      const radius = Math.min(47, box.width * 0.099) * (0.68 + 0.32 * impacts())
      if (clicks.length === 10) clicks.shift()
      clicks.push(
        new Nova(
          e.clientX - box.left,
          e.clientY - box.top,
          performance.now() / 1000,
          radius,
          'click',
          impacts,
        ),
      )
      wake()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(root)
    observer.observe(title)
    window.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('click', click, { capture: true, passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    window.addEventListener('blur', leave)
    document.addEventListener('visibilitychange', resume)
    reduced.addEventListener('change', resume)
    return () => {
      layout = ''
      stopWorker()
      cancelAnimationFrame(resizeFrame)
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      document.removeEventListener('click', click, true)
      document.documentElement.removeEventListener('pointerleave', leave)
      window.removeEventListener('blur', leave)
      document.removeEventListener('visibilitychange', resume)
      reduced.removeEventListener('change', resume)
    }
  }, [])
  return (
    <div className="sky" ref={ref} aria-hidden="true">
      <canvas />
      <canvas />
    </div>
  )
}
