export const fade = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
// The editor and theme picker share the generator, but never need a cloud texture.
let field: Float32Array | undefined
function noise(x: number, y: number) {
  if (!field) {
    const random = generator(1643)
    field = new Float32Array(256 * 256)
    for (let i = 0; i < field.length; i++) field[i] = random() - 0.5
  }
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
export function clouds(x: number, y: number) {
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

export type Star = { x: number; y: number; size: number; light: number; phase: number }

export function geometry(width: number, height: number, headingWidth: number) {
  const mobile = width < 700
  const right = (width + headingWidth) / 2
  const end = Math.min(width * (mobile ? 0.98 : 0.88), right + width * (mobile ? 0.03 : 0.085))
  const cx = end * 1.07,
    cy = -height * 0.1
  const rx = cx - width * (mobile ? 0.035 : 0.12),
    ry = height * (mobile ? 1.03 : 0.995)
  const lightEnd = Math.min(width * 0.62, right - 15)
  const density = Math.min(1, Math.sqrt(980000 / (width * height)))

  const spread = Math.min(width * 0.125, height * 0.128)
  return { width, height, cx, cy, rx, ry, spread, density, end, lightEnd }
}
export type Orbit = ReturnType<typeof geometry>
export function starScale(width: number, height: number, pixelRatio: number) {
  // Keep subpixel detail on phones without allocating a screen-sized 2x layer on large monitors.
  return Math.min(pixelRatio, 2, Math.sqrt(2_000_000 / (width * height)))
}
export function distance({ cx, cy, rx, ry, spread }: Orbit) {
  return (x: number, y: number) => {
    const u = (x - cx) / rx,
      v = (y - cy) / ry,
      dx = u / rx,
      dy = v / ry
    return (u * u + v * v - 1) / (2 * spread * Math.sqrt(dx * dx + dy * dy))
  }
}
// Overscan gives the rotating dust lane room beyond the bottom and right edges.
export function rasterize(orbit: Orbit) {
  const { width, height, spread, density, end, lightEnd } = orbit
  // Beyond the taper every column is transparent. Keep one for bilinear sampling.
  const fadeWidth = width * 0.155
  const cols = Math.ceil((end + fadeWidth) * density) + 1,
    rows = Math.ceil(Math.round(height * density) * 1.23)
  const image = new ImageData(cols, rows),
    rng = generator(72943)
  const points: Star[] = []
  const lane = distance(orbit)
  for (let i = 0; i < cols; i++) {
    const x = i / density,
      t = x / width
    const taper = fade((end + fadeWidth - x) / fadeWidth)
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

  return { image, points }
}

// Inverse-map just the moving patch. Sampling the original cloud field at each
// frame lets the filaments drift through the flow without accumulating blur.
export function displaceGas(
  source: ImageData,
  patch: ImageData,
  radius: number,
  weight: number,
  center: { x: number; y: number },
  orbit?: { x: number; y: number; cos: number; sinX: number; sinY: number },
) {
  const { width, height, data } = source
  // Nova plumes expand in their own frame with a transparent margin for bent filaments.
  const transform = orbit ?? {
    x: center.x - (patch.width - width) / 2,
    y: center.y - (patch.height - height) / 2,
    cos: 1,
    sinX: 0,
    sinY: 0,
  }
  const stride = width * 4
  const pixels = patch.data
  const invRadius2 = 1 / (radius * radius)
  const border = orbit ? (radius + 1) ** 2 * invRadius2 : Infinity
  for (let j = 0; j < patch.height; j++) {
    const dy = j + 0.5 - center.y
    for (let i = 0; i < patch.width; i++) {
      const dx = i + 0.5 - center.x
      const t = (dx * dx + dy * dy) * invRadius2
      // The canvas clips the corners. Include its antialiased fringe.
      if (t > border) continue
      const f = Math.max(0, 1 - t)
      const bend = 0.68 * weight * f * f * f
      const scale = 1 - bend * f
      const x = transform.x + (dx * transform.cos + dy * transform.sinX) * scale - 0.5
      const y = transform.y + (dy * transform.cos - dx * transform.sinY) * scale - 0.5
      const out = 4 * (j * patch.width + i)
      if (x < 0 || x >= width - 1 || y < 0 || y >= height - 1) {
        pixels[out + 3] = 0
        continue
      }

      // Thin the gas as it spreads, and brighten it gently where it gathers.
      const density = scale * (scale + 8 * t * bend)
      const light = 0.25 + 0.75 * Math.min(density, 1.16)
      const a = Math.floor(x),
        b = Math.floor(y)
      const u = x - a,
        v = y - b
      const base = b * stride + a * 4
      for (let k = 0; k < 4; k++) {
        const p = base + k
        const top = mix(data[p], data[p + 4], u)
        const bottom = mix(data[p + stride], data[p + stride + 4], u)
        pixels[out + k] = (k === 3 ? 1 : light) * mix(top, bottom, v)
      }
    }
  }
}
