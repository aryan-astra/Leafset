import { memo } from 'react'
import { portraitArt } from './portraitSeeds'

const tau = Math.PI * 2
const { cos, sin } = Math
type Point = [number, number]

// Sample a closed parametric curve in a 96-unit circle. Use solid shapes and
// generous strokes so the geometry remains legible in a 28-pixel sidebar.
function strokePath(points: Point[]) {
  return points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)).join('')
}
const sample = (n: number, at: (i: number) => Point) => Array.from({ length: n }, (_, i) => at(i))
const radial = (r: number, t: number): Point => [r * cos(t), r * sin(t)]
const curve = (at: (t: number) => Point) => strokePath(sample(180, (i) => at((i * tau) / 180))) + 'Z'
const repeat = (n: number, draw: (i: number) => React.ReactNode) =>
  Array.from({ length: n }, (_, i) => draw(i))

// Clip each cell to the half-planes on its side of the seed bisectors.
function voronoiCell(points: Point[], [x, y]: Point) {
  let cell = sample(32, (i) => radial(35, (i * tau) / 32))
  for (const [otherX, otherY] of points) {
    const dx = otherX - x
    const dy = otherY - y
    if (dx === 0 && dy === 0) continue
    const side = ([u, v]: Point) => (u - x - dx / 2) * dx + (v - y - dy / 2) * dy
    const next: Point[] = []
    for (let i = 0; i < cell.length; i++) {
      const start = cell[i]
      const end = cell[(i + 1) % cell.length]
      const a = side(start)
      const b = side(end)
      if (a <= 0) next.push(start)
      if (a <= 0 !== b <= 0) {
        const t = a / (a - b)
        next.push([start[0] + t * (end[0] - start[0]), start[1] + t * (end[1] - start[1])])
      }
    }
    cell = next
  }
  return cell
}

function pattern({ name, paper, ink, a, b, k }: ReturnType<typeof portraitArt>) {
  switch (name) {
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
    case 'Wavefronts': {
      const rows = 3 + (k % 3)
      return (
        <g fill="none" stroke={ink} strokeWidth="4.2" strokeLinecap="round">
          {repeat(rows, (row) => {
            const y = (row - (rows - 1) / 2) * (53 / rows)
            const width = 29 - 0.27 * Math.abs(y)
            return (
              <path
                key={row}
                d={strokePath(
                  sample(42, (i) => {
                    const t = i / 41
                    return [
                      width * (2 * t - 1),
                      y + (4 + 4 * a) * sin(tau * (1 + (k % 2) + b * 0.4) * t + row * b),
                    ]
                  }),
                )}
              />
            )
          })}
        </g>
      )
    }
    case 'Diffraction': {
      const orders = 2 + (k % 3)
      const step = 32 / orders
      return (
        <>
          <rect x="-4" y="-30" width="8" height="60" rx="4" />
          {repeat(orders * 2, (i) => {
            const order = 1 + Math.floor(i / 2)
            const x = order * step * (i % 2 ? 1 : -1)
            const height = 38 / (order + 0.5 + a) + 5 * sin(order * b * Math.PI) ** 2
            return <rect key={i} x={x - 2.4} y={-height / 2} width="4.8" height={height} rx="2.4" />
          })}
          <circle cy="38" r="3.4" />
        </>
      )
    }
    case 'Voronoi': {
      const n = 4 + (k % 5)
      const points = sample(n, (i) =>
        radial(16 + 12 * sin(i * 1.9 + tau * a) ** 2, (tau * i) / n + 0.3 * sin(i + b)),
      )
      points.push(radial(4 + 5 * b, a * tau))
      return (
        <>
          {points.map((point, i) => (
            <path
              key={i}
              d={strokePath(voronoiCell(points, point)) + 'Z'}
              fill={i === n ? ink : 'none'}
              stroke={ink}
              strokeWidth="2.8"
            />
          ))}
        </>
      )
    }
    case 'Polyhedra': {
      const n = 3 + (k % 4)
      const face = (r: number, dx: number, dy: number, theta: number) =>
        sample(n, (i) => {
          const [x, y] = radial(r, (i * tau) / n + theta)
          return [x + dx, y + dy]
        })
      const front = face(22 + 4 * a, -8, 6, 0)
      const back = face(15 + 4 * b, 12, -14, 0.65 * b)
      return (
        <g stroke={ink} strokeWidth="3.8" fill="none">
          <path d={strokePath(back) + 'Z'} />
          {front.map((point, i) => (
            <path key={i} d={strokePath([point, back[i]])} />
          ))}
          <path d={strokePath(front) + 'Z'} fill={paper} />
        </g>
      )
    }
    case 'Histograms': {
      const n = 5 + (k % 3)
      const step = 58 / n
      return (
        <>
          {repeat(n, (i) => {
            const height = 10 + 43 * sin(Math.PI * (0.15 + a * 0.8 + (i * (1.4 + b)) / n)) ** 2
            return (
              <rect
                key={i}
                x={-29 + i * step}
                y={23 - height}
                width={step - 2.4}
                height={height}
                rx="1.6"
              />
            )
          })}
          <path d="M-31 30h62" stroke={ink} strokeWidth="3.8" strokeLinecap="round" />
        </>
      )
    }
    case 'Fractals': {
      function branch(x: number, y: number, angle: number, length: number, depth: number): string {
        const dx = x + length * cos(angle)
        const dy = y + length * sin(angle)
        const line = strokePath([
          [x, y],
          [dx, dy],
        ])
        if (!depth) return line
        return (
          line +
          branch(dx, dy, angle - 0.35 - a * 0.5, length * (0.59 + b * 0.12), depth - 1) +
          branch(dx, dy, angle + 0.41 + b * 0.48, length * (0.69 - a * 0.15), depth - 1)
        )
      }
      return (
        <path
          d={branch(0, 33, -Math.PI / 2, 28, 2 + (k % 2))}
          fill="none"
          stroke={ink}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      )
    }
    case 'Möbius bands': {
      const width = 7 + a * 5
      const band = (t: number, edge: number): Point => [
        (25 + edge * width * cos(t / 2)) * cos(t),
        (16 + edge * width * cos(t / 2) * 0.7) * sin(t) + edge * width * sin(t / 2),
      ]
      return (
        <>
          <path d={curve((t) => band(t * 2, 1))} fill="none" stroke={ink} strokeWidth="4" />
          {repeat(7 + (k % 7), (i) => {
            const t = (i * tau) / (7 + (k % 7)) + b / 2
            return (
              <path key={i} d={strokePath([band(t, -1), band(t, 1)])} stroke={ink} strokeWidth="2.6" />
            )
          })}
        </>
      )
    }
    case 'Conics': {
      const n = 2 + (k % 3)
      return (
        <g fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round">
          {repeat(n, (row) => (
            <path
              key={row}
              d={strokePath(
                sample(44, (i) => {
                  const t = (2 * i) / 43 - 1
                  return k % 2
                    ? [(row % 2 ? -1 : 1) * (8 + row * 4 + 12 * t * t), 26 * t]
                    : [27 * t, 31 * t * t * (0.6 + a * 0.4) + row * (53 / n) - 30]
                }),
              )}
            />
          ))}
          <circle
            cx={k % 2 ? 0 : (a - 0.5) * 22}
            cy={k % 2 ? (b - 0.5) * 37 : 27}
            r="3"
            fill={ink}
            stroke="none"
          />
        </g>
      )
    }
    case 'Eclipses': {
      const r = 24 + 5 * a
      const dx = (9 + 11 * b) * (k % 2 ? 1 : -1)
      return (
        <>
          <circle r={r} />
          <circle cx={dx} cy={-6 + 12 * a} r={r - 3 + b * 7} fill={paper} />
          {repeat(1 + (k % 4), (i) => {
            const [x, y] = radial(33 + b * 3, i * 0.63 + (dx > 0 ? -0.8 : 2))
            return <circle key={i} cx={x} cy={y} r={i === 0 ? 4.1 : 2.7} />
          })}
        </>
      )
    }
    case 'Star maps': {
      const n = 5 + (k % 4)
      const points = sample(n, (i) =>
        radial(10 + 25 * sin(a * tau + i * 1.53) ** 2, (tau * i) / n + b * sin(i)),
      )
      return (
        <>
          <path d={strokePath(points)} fill="none" stroke={ink} strokeWidth="2.8" />
          {points.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i === k % n ? 6 : 3.7} />
          ))}
        </>
      )
    }
    case 'Field lines': {
      const n = 2 + (k % 3)
      const poles = 24 + b * 6
      return (
        <>
          <g fill="none" stroke={ink} strokeWidth="3.1">
            {repeat(n * 2, (i) => {
              const arch = (i % 2 ? 1 : -1) * (9 + Math.floor(i / 2) * (36 / n))
              const lean = (a - 0.5) * 31
              return (
                <path
                  key={i}
                  d={`M${-poles} 0C${lean - poles} ${arch},${lean + poles} ${arch},${poles} 0`}
                />
              )
            })}
          </g>
          <circle cx={-poles} r="5.5" />
          <circle cx={poles} r="5.5" fill={paper} stroke={ink} strokeWidth="3.4" />
        </>
      )
    }
    case 'Lattices': {
      const rows = 4 + (k % 3)
      const step = 64 / rows
      return repeat(rows * rows, (i) => {
        const row = Math.floor(i / rows)
        const x = ((i % rows) - (rows - 1) / 2 + (row % 2 ? a * 0.55 : -b * 0.55)) * step
        const y = (row - (rows - 1) / 2) * step
        const r = Math.hypot(x, y)
        if (r > 36) return null
        return <circle key={i} cx={x} cy={y} r={1.8 + 3.7 * sin(r * 0.12 + b * Math.PI) ** 2} />
      })
    }
  }
}
export const Portrait = memo(function Portrait({ seed }: { seed: number }) {
  const art = portraitArt(seed)
  const { paper, ink, angle } = art
  return (
    <span className="avatar" aria-hidden="true">
      <svg viewBox="-48 -48 96 96" fill={ink}>
        <circle r="48" fill={paper} />
        <g strokeLinejoin="round" transform={`rotate(${angle})`}>
          {pattern(art)}
        </g>
      </svg>
    </span>
  )
})
