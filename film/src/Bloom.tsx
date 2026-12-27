import { useLayoutEffect, useRef } from 'react'
import { useCurrentFrame, useVideoConfig } from 'remotion'
import { seeds } from './Sunflower'

const turn = Math.PI * 2
const limit = (x: number) => Math.max(0, Math.min(1, x))

// Draw two staggered rows of florets. Their curved veins follow their opening,
// and the same phyllotaxis as the printed figure fills the central disk.
function petals(c: CanvasRenderingContext2D, t: number, back: boolean) {
  const count = back ? 34 : 21
  for (let i = 0; i < count; i++) {
    const a = (i * turn) / count + (back ? 0 : 0.07)
    const opened = 1 - (1 - limit((t - 0.09 * Math.sin(3 * a) + (back ? 0.2 : 0)) / 1.66)) ** 3
    c.save()
    c.rotate(a)
    c.translate(254, 0)
    c.scale((back ? 1 : 0.88) * (0.7 + 0.3 * opened) + 0.045 * Math.cos(7 * a), back ? 0.8 : 1)
    c.rotate(0.21 - opened * 0.24 + 0.055 * Math.cos(5 * a))
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(46, -62, 193, -109, 306, -46)
    c.quadraticCurveTo(372, -7, 422, -21)
    c.bezierCurveTo(356, 31, 182, 158, 0, 0)
    const fill = c.createLinearGradient(70, 0, 382, -10)
    fill.addColorStop(0, back ? '#995108' : '#c7660b')
    fill.addColorStop(0.54, back ? '#e6940d' : '#f9b51b')
    fill.addColorStop(1, back ? '#ffcb38' : '#ffe26a')
    c.fillStyle = fill
    c.fill()
    c.strokeStyle = '#92490b'
    c.lineWidth = 1.4
    c.stroke()
    c.clip()
    for (let vein = -10; vein <= 10; vein++) {
      c.beginPath()
      c.moveTo(8, 0)
      c.bezierCurveTo(134, 10 * vein, 248, 10 * vein - 8, 416, -19)
      c.lineWidth = vein % 4 === 0 ? 2 : 1
      c.strokeStyle = vein > 0 ? '#7e420534' : '#fff5a680'
      c.stroke()
    }
    c.restore()
  }
}

function draw(c: CanvasRenderingContext2D, t: number) {
  c.clearRect(0, 0, 1440, 1440)
  c.save()
  c.translate(720, 720)
  c.rotate(0.026 * t - 0.12 * Math.exp(-2 * t))
  petals(c, t, true)
  petals(c, t, false)

  const disk = c.createRadialGradient(0, 0, 0, 0, 0, 368)
  disk.addColorStop(0, '#081d15')
  disk.addColorStop(0.7, '#42280b')
  disk.addColorStop(1, '#9c4806')
  c.fillStyle = disk
  c.beginPath()
  c.arc(0, 0, 353, 0, turn)
  c.fill()

  for (const { x, y, a, r } of seeds) {
    const growth = limit((t - r * 1.04 + 0.73) / 0.95)
    const size = 0.3 + 0.7 * growth * (2 - growth)
    c.save()
    c.translate(338 * x, 338 * y)
    c.rotate(a - 0.7 * size)
    c.scale(size, size)
    c.beginPath()
    c.moveTo(-12.6, 0)
    c.bezierCurveTo(-7, -16, 10, -10, 13, -1)
    c.bezierCurveTo(9, 9, -5, 15, -12.6, 0)
    const glare = 5 * Math.cos(a * 13) + 4 * Math.sin(18 * r - 2.7 * t)
    const light = 21 + 35 * r ** 2 + glare
    c.fillStyle = 'hsl(' + (34 + 11 * r) + ' 93% ' + light + '%)'
    c.fill()
    c.beginPath()
    c.moveTo(-9, -2)
    c.quadraticCurveTo(0, -11, 9, -3)
    c.lineWidth = 1.8
    c.strokeStyle = '#fff6a993'
    c.stroke()
    c.restore()
  }
  c.restore()
}

export const Bloom = () => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  useLayoutEffect(() => {
    const c = canvas.current?.getContext('2d')
    if (c) draw(c, frame / fps)
  }, [frame, fps])
  return <canvas ref={canvas} width={1440} height={1440} />
}
