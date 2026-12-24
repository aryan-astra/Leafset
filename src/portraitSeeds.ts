const legacy = ['Orbits', 'Phyllotaxis', 'Lissajous', 'Harmonics', 'Contours', 'Spirals'] as const
const additional = [
  'Wavefronts',
  'Diffraction',
  'Voronoi',
  'Polyhedra',
  'Histograms',
  'Fractals',
  'Möbius bands',
  'Conics',
  'Eclipses',
  'Star maps',
  'Field lines',
  'Lattices',
] as const
const families = [...legacy, ...additional]

const inks = [
  ['#f2aa86', '#582019'],
  ['#b1caef', '#182c58'],
  ['#a3ccbb', '#143f34'],
  ['#dfbcf4', '#492452'],
  ['#efd090', '#493218'],
  ['#edafbb', '#602334'],
  ['#b9b6f4', '#292451'],
  ['#c8d996', '#30401a'],
  ['#f0e4d1', '#3e3328'],
  ['#98d1d8', '#113b49'],
]
const version = 2 ** 32
const period = families.length * inks.length
const maxSeed = version + version * period - 1
let serials: Uint32Array | undefined

export function storedPortrait(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= maxSeed ? value : value >>> 0
}

export function portraitDesign(seed: number) {
  if (seed < version) {
    const family = seed % legacy.length
    return {
      family,
      palette: Math.floor(seed / legacy.length) % inks.length,
      angle: (seed >>> 6) % 360,
      a: ((seed >>> 10) & 255) / 255,
      b: ((seed >>> 18) & 255) / 255,
      k: seed >>> 26,
    }
  }
  const encoded = seed - version
  const family = encoded % families.length
  const palette = Math.floor(encoded / families.length) % inks.length
  const serial = Math.floor(encoded / period)
  const a = (Math.imul(serial, 0x9e3779b1) >>> 0) / version
  const b = (Math.imul(serial, 0x85ebca77) >>> 0) / version
  return { family, palette, a, b, k: serial % 64, angle: Math.floor(a * 360) }
}

export function portraitName(seed: number) {
  return families[portraitDesign(seed).family]
}

export function portraitArt(seed: number) {
  const { family, palette, ...geometry } = portraitDesign(seed)
  const [paper, ink] = inks[palette]
  return { ...geometry, name: families[family], paper, ink }
}

const choose = <T>(pool: T[]) => pool[Math.floor(Math.random() * pool.length)]

export function portraitOptions(current?: number, previous: number[] = []) {
  const cursors = (serials ??= crypto.getRandomValues(new Uint32Array(families.length)))
  const selected = current === undefined ? undefined : portraitDesign(current)
  const recent = previous.map(portraitDesign)
  const excluded = new Set(recent.map((design) => design.family))
  if (selected) excluded.add(selected.family)
  const available = families.map((_, i) => i).filter((i) => !excluded.has(i))
  const colors = inks.map((_, i) => i).filter((i) => i !== selected?.palette)
  return Array.from({ length: legacy.length }, (_, slot) => {
    if (
      current !== undefined &&
      selected?.family !== undefined &&
      selected.family % legacy.length === slot
    )
      return current
    const family = choose(available)
    available.splice(available.indexOf(family), 1)
    const color = choose(colors.filter((i) => i !== recent[slot]?.palette))
    colors.splice(colors.indexOf(color), 1)
    // Each family walks its full 32-bit sequence before reusing a design seed.
    const serial = (cursors[family] + 1) >>> 0
    cursors[family] = serial
    return version + serial * period + color * families.length + family
  })
}
