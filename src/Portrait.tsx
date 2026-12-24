import { memo } from 'react'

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
const names = ['Orbits', 'Phyllotaxis', 'Lissajous', 'Harmonics', 'Contours', 'Spirals']
const tau = Math.PI * 2
const { cos, sin } = Math

// Sample a closed parametric curve in a 96-unit circle. Use solid shapes and
// generous strokes so the geometry remains legible in a 28-pixel sidebar.
function curve(at: (t: number) => [number, number]) {
  let d = ''
  for (let i = 0; i < 180; i++) {
    const [x, y] = at((i * tau) / 180)
    d += (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)
  }
  return d + 'Z'
}
const repeat = (n: number, draw: (i: number) => React.ReactNode) =>
  Array.from({ length: n }, (_, i) => draw(i))

// One of each pattern and six different inks, even after shuffling.
export function portraitOptions(current?: number, previous?: number[]) {
  const seeds = crypto.getRandomValues(new Uint32Array(names.length))
  const colors = inks.map((_, i) => i)
  const reserve = current === undefined ? -1 : Math.floor(current / names.length) % inks.length
  if (reserve >= 0) colors.splice(reserve, 1)
  const period = names.length * inks.length
  return names.map((_, i) => {
    if (current !== undefined && current % names.length === i) return current
    const seed = seeds[i]
    const last = previous && Math.floor(previous[i] / names.length) % inks.length
    const available = colors.filter((c) => c !== last)
    const color = available[(seed >>> 16) % available.length]
    colors.splice(colors.indexOf(color), 1)
    return Math.floor((seed >>> 1) / period) * period + color * names.length + i
  })
}

export function portraitName(seed: number) {
  return names[seed % names.length]
}

function pattern(seed: number, paper: string, ink: string) {
  const a = ((seed >>> 10) & 255) / 255
  const b = ((seed >>> 18) & 255) / 255
  const k = seed >>> 26
  switch (portraitName(seed)) {
    case 'Orbits': {
      const n = 3 + (k % 2)
      const minor = 11 + 5 * a
      return (
        <>
          {repeat(n, (i) => (
            <ellipse
              key={i}
              rx="36"
              ry={minor}
              transform={`rotate(${(180 * i) / n})`}
              fill="none"
              stroke={ink}
              strokeWidth={n === 3 ? 4.6 : 3.8}
            />
          ))}
          <circle r={4 + 2 * b} />
          <circle
            cx={36 * cos(tau * b)}
            cy={minor * sin(tau * b)}
            r="5"
            stroke={paper}
            strokeWidth="2"
          />
        </>
      )
    }
    case 'Phyllotaxis': {
      const n = 28 + (k % 21)
      const golden = Math.PI * (3 - Math.sqrt(5)) * (b > 0.5 ? 1 : -1)
      return repeat(n, (i) => {
        const r = 34 * Math.sqrt(i / n)
        const size = (2.5 + a * 0.8 + (2.1 * i) / n) * Math.sqrt(38 / n)
        return <circle key={i} cx={r * cos(i * golden)} cy={r * sin(i * golden)} r={size} />
      })
    }
    case 'Lissajous': {
      const pairs = [
        [1, 2],
        [2, 3],
        [3, 4],
        [1, 3],
        [2, 5],
      ]
      const [m, n] = pairs[k % pairs.length]
      const phase = ((0.32 + 0.36 * a) * Math.PI) / n
      const x = 23 + b * 4,
        y = 27 - b * 4
      return (
        <path
          fill="none"
          stroke={ink}
          strokeWidth={m + n > 5 ? 4.2 : 5.8}
          d={curve((t) => [x * cos(m * t + phase), y * cos(n * t)])}
        />
      )
    }
    case 'Harmonics': {
      const n = 4 + (k % 6)
      return (
        <>
          <path
            d={curve((t) => {
              const r = 26 + (8 + 4 * a) * cos(n * t)
              const angle = t + 0.12 * b * sin(n * t)
              return [r * cos(angle), r * sin(angle)]
            })}
          />
          <circle r={7 + 5 * b} fill={paper} />
        </>
      )
    }
    case 'Contours': {
      const n = 3 + (k % 3)
      return (
        <>
          {repeat(4, (i) => (
            <path
              key={i}
              fill="none"
              stroke={ink}
              strokeWidth="4.2"
              d={curve((t) => {
                const r =
                  (10 + i * 7.7) * (1 + 0.115 * cos(t * n + i * a * 0.6) + 0.06 * sin(2 * t + tau * b))
                return [r * cos(t) + (3 - i) * 1.45, r * sin(t) - (3 - i) * 1.12]
              })}
            />
          ))}
          <circle cx="5.8" cy="-4.48" r="4" />
        </>
      )
    }
    case 'Spirals': {
      const n = 3 + (k % 4)
      const turn = (b > 0.5 ? 1 : -1) * (1.45 + 1.25 * a)
      return repeat(n, (i) => (
        <path
          key={i}
          transform={`rotate(${(360 * i) / n})`}
          d={curve((t) => {
            const f = (1 - cos(t)) / 2
            const r = 4 + 32 * f
            const angle = turn * f + (sin(t) * 1.8) / n
            return [r * cos(angle), r * sin(angle)]
          })}
        />
      ))
    }
  }
}
export const Portrait = memo(function Portrait({ seed }: { seed: number }) {
  const [paper, ink] = inks[Math.floor(seed / names.length) % inks.length]
  const angle = (seed >>> 6) % 360
  return (
    <span className="avatar" aria-hidden="true">
      <svg viewBox="-48 -48 96 96" fill={ink}>
        <circle r="48" fill={paper} />
        <g strokeLinejoin="round" transform={`rotate(${angle})`}>
          {pattern(seed, paper, ink)}
        </g>
      </svg>
    </span>
  )
})
