import { useEffect, useRef } from 'react'

type Point = [number, number]
type Figure = { x: number; y: number; kind: number; u: number; v: number; last: number; born: number }

// Static paper coordinates keep the diagram anchored while the pointer adjusts its variables.
function draw(ctx: CanvasRenderingContext2D, figure: Figure, size: number, opacity: number) {
  const { x, y, kind, u, v } = figure
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.lineWidth = 0.82
  ctx.lineJoin = 'round'
  ctx.fillStyle = ctx.strokeStyle = '#dddcd6'
  ctx.font = '10px "Courier New",monospace'
  function path(points: Point[], alpha = 0.45, dashed = false) {
    ctx.globalAlpha = alpha * opacity
    ctx.setLineDash(dashed ? [2, 4] : [])
    ctx.beginPath()
    for (const p of points) ctx.lineTo(...p)
    ctx.stroke()
  }
  function dot([x, y]: Point, r = 1.8, alpha = 0.8) {
    ctx.globalAlpha = opacity * alpha
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fill()
  }
  function label(text: string, [x, y]: Point, alpha = 0.68) {
    ctx.globalAlpha = opacity * alpha
    ctx.fillText(text, x, y)
  }
  for (let i = -5; i <= 5; i++) for (let j = -3; j <= 3; j++) dot([24 * i, 24 * j], 0.8, 0.17)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const a = i * 120,
        b = j * 72
      path(
        [
          [a - 3, b],
          [a + 3, b],
        ],
        0.39,
      )
      path(
        [
          [a, b - 3],
          [a, b + 3],
        ],
        0.39,
      )
    }
  if (kind === 0) {
    // Orthogonal projection onto a one-dimensional subspace.
    const p: Point = [35 + u * 28, -34 + v * 24],
      origin: Point = [-88, 49]
    const k = ((p[0] + 88) * 3 - (p[1] - 49)) / 10
    const q: Point = [-88 + 3 * k, 49 - k]
    path([origin, [100, 49]], 0.21)
    path([origin, [-88, -58]], 0.21)
    path([origin, [99, -13]], 0.78)
    path([origin, p], 0.68)
    path([q, p], 0.66, true)
    path(
      [
        [q[0] - 6, q[1] + 2],
        [q[0] - 8, q[1] - 4],
        [q[0] - 2, q[1] - 6],
      ],
      0.63,
    )
    dot(p)
    dot(q)
    dot(origin)
    label('v', [p[0] + 6, p[1] - 4])
    label('proj_u v', [q[0] - 7, q[1] + 16])
    label('u', [98, -20])
    label('P = uu^T / (u^T u)', [-118, 95])
  } else if (kind === 1) {
    // A deterministic sample and its least-squares fit.
    const points: Point[] = Array.from({ length: 39 }, (_, i) => {
      const x = ((i * 53) % 181) - 90
      return [x, -x * (0.37 + 0.11 * u) + (((i * i * 41) % 47) - 23) * (1 + v * 0.38)]
    })
    const mean = (a: number[]) => a.reduce((n, k) => n + k, 0) / a.length
    const mx = mean(points.map((p) => p[0])),
      my = mean(points.map((p) => p[1]))
    const slope =
      mean(points.map(([x, y]) => (x - mx) * (y - my))) / mean(points.map(([x]) => (x - mx) ** 2))
    const value = (x: number) => my + slope * (x - mx)
    path(
      [
        [-100, -57],
        [-100, 60],
        [105, 60],
      ],
      0.5,
    )
    for (const p of points) {
      path([p, [p[0], value(p[0])]], 0.24)
      dot(p, 1.5, 0.78)
    }
    path(
      [
        [-98, value(-98)],
        [100, value(100)],
      ],
      0.9,
    )
    label('y = Xb + e', [-118, 95])
    label('n = 39', [66, 95], 0.5)
  } else {
    // A parallel projection of the unit cube and a moving section plane.
    const project = (a: number, b: number, c: number): Point => [
      (a - 0.5) * (95 + u * 16) - (b - 0.5) * (68 - u * 14),
      (a - 0.5) * 24 + (b - 0.5) * (38 + v * 12) - (c - 0.5) * 68,
    ]
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        path([project(i, j, 0), project(i, j, 1)], 0.55, !i && !j)
        path([project(i, 0, j), project(i, 1, j)], 0.55, !i && !j)
        path([project(0, i, j), project(1, i, j)], 0.55, !i && !j)
        dot(project(i, j, 1), 1.3)
      }
    const z = 0.5 - v * 0.32
    for (let n = 0; n <= 18; n++) path([project(0, n / 18, z), project(1, n / 18, z)], 0.38)
    path(
      [project(0, 0, z), project(1, 0, z), project(1, 1, z), project(0, 1, z), project(0, 0, z)],
      0.95,
    )
    label('z = ' + z.toFixed(2), [-118, 95])
    label('[0, 1]^3', [67, 95], 0.5)
  }
  ctx.restore()
}

export function Sky() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0,
      height = 0,
      frame = 0
    const figures = new Map<number, Figure>()
    function resize() {
      figures.clear()
      width = canvas.clientWidth
      height = canvas.clientHeight
      const ratio = Math.min(devicePixelRatio, 2)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      ctx!.scale(ratio, ratio)
    }
    function paint(t: number) {
      frame = 0
      ctx!.clearRect(0, 0, width, height)
      if (reduced.matches || document.hidden) {
        figures.clear()
        return
      }
      for (const [key, f] of figures) {
        const age = Math.max(0, t - f.last)
        if (age > 1480) {
          figures.delete(key)
          continue
        }
        const opacity = Math.min(1, (t - f.born) / 180) * Math.min(1, (1480 - age) / 1150)
        draw(
          ctx!,
          f,
          Math.min(1.2, width < 760 ? 0.55 : width / 1300, height / 685),
          Math.max(0, opacity) * 0.53,
        )
      }
      if (figures.size) frame = requestAnimationFrame(paint)
    }
    function move(e: PointerEvent) {
      if (!width || !height || reduced.matches) return
      const box = canvas.getBoundingClientRect()
      const x = e.clientX - box.left,
        y = e.clientY - box.top
      const cols = width < 760 ? 1 : width < 1250 ? 4 : Math.round(width / 330),
        rows = Math.max(3, Math.round(height / 275))
      const w = width / cols,
        h = height / rows
      let i = Math.min(cols - 1, Math.floor(x / w)),
        j = Math.min(rows - 1, Math.floor(y / h))
      // Keep the reading area clear even when the pointer is over the title.
      const horizontal = (x / width) * 2 - 1,
        vertical = (y / height) * 2 - 1
      if (
        j > 0 &&
        j < rows - 1 &&
        Math.abs((i + 0.5) * w - width / 2) < Math.min(width * 0.4, 303) + 0.1 * width
      ) {
        if (cols === 1 || Math.abs(vertical) > Math.abs(horizontal)) j = vertical < 0 ? 0 : rows - 1
        else i = horizontal < 0 ? 0 : cols - 1
      }
      const a = (i + 0.5) * w,
        b = j === 0 ? h * 0.42 : j === rows - 1 ? height - h * 0.52 : (j + 0.5) * h
      const key = j * cols + i,
        now = performance.now()
      figures.set(key, {
        x: a,
        y: b,
        kind: (i + j * 2) % 3,
        u: Math.max(-1, Math.min(1, (x - a) / w + horizontal * 0.55)),
        v: Math.max(-1, Math.min(1, (y - b) / h + vertical * 0.55)),
        born: figures.get(key)?.born ?? now,
        last: now,
      })
      if (!frame) frame = requestAnimationFrame(paint)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      window.removeEventListener('pointermove', move)
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])
  return (
    <div className="sky" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  )
}
