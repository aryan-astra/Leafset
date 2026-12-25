import { AbsoluteFill, Img, staticFile } from 'remotion'
import { Mouse, font, ramp, step, useTime } from './Footage'
export const ink = '#1b1c1d',
  paper = '#f7f5ef',
  red = '#be4c2b'
export const display = 'Georgia, "Times New Roman", serif'
export function glide(t: number, a: number, b: number) {
  const v = ramp(t, a, b)
  return v * v * (3 - 2 * v)
}
type Frame = [number, number, number, number]
type Point = [number, number, number, number?]
type Take = [number, string, number?]
function track(t: number, points: Point[]) {
  const n = points.findIndex((pt) => pt[0] > t)
  const a = points[n < 0 ? points.length - 1 : Math.max(0, n - 1)]
  const b = points[n] ?? a
  const k = a === b ? 0 : glide(t, a[0], b[0])
  return [
    a[1] + k * (b[1] - a[1]),
    a[2] + k * (b[2] - a[2]),
    (a[3] ?? 1) + k * ((b[3] ?? 1) - (a[3] ?? 1)),
  ]
}
type FrameProps = {
  folder: string
  takes: Take[]
  // Crop of the original 1440 x 900 workspace in CSS pixels.
  crop?: Frame
  // Scene position and rendered width.
  stage?: [number, number, number]
  focus?: Point[]
  pointer?: Point[]
  clicks?: number[]
  radius?: number
  clean?: boolean
  children?: React.ReactNode
}
export function Plate({
  folder,
  takes,
  crop = [0, 0, 1440, 900],
  stage,
  focus,
  pointer,
  clicks = [],
  radius = 22,
  clean = false,
  children,
}: FrameProps) {
  const t = useTime()
  const [u, v, w, h] = crop
  const [x, y, width] = stage ?? [960, 493, Math.min(1710, (844 * w) / h)]
  const zoom = width / w
  const height = zoom * h
  const [cx, cy, s] = focus ? track(t, focus) : [u + w / 2, v + h / 2, 1]
  const z = zoom * s
  const i = takes.reduce((hit, k, j) => (k[0] <= t + 0.000001 ? j : hit), 0)
  const now = takes[i]
  const fade = now[2] ? glide(t, now[0], now[0] + now[2]) : 1
  const draw = (k: number, opacity: number) => (
    <Img
      key={k}
      src={staticFile(folder + '/' + takes[k][1] + '.png')}
      style={{ position: 'absolute', width: 1440, height: 'auto', top: 0, left: 0, opacity }}
    />
  )
  const [px, py, o] = track(t, pointer ?? [[0, 0, 0, 0]])
  return (
    <div
      style={{
        position: 'absolute',
        left: x - width / 2,
        top: y - height / 2,
        width,
        height,
        borderRadius: radius,
        background: '#111',
        boxShadow: clean
          ? 'none'
          : '0 28px 55px -24px #2b221544,0 6px 16px -7px #2b22151e,0 0 0 1px #15131019',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: width / 2,
          top: height / 2,
          width: 1440,
          height: 900,
          transformOrigin: '0 0',
          transform: 'scale(' + z + ') translate(' + -cx + 'px,' + -cy + 'px)',
        }}
      >
        {i > 0 && fade < 1 && draw(i - 1, 1)}
        {draw(i, fade)}
        {children}
      </div>
      {pointer && (
        <Mouse
          x={width / 2 + (px - cx) * z}
          y={height / 2 + (py - cy) * z}
          t={t}
          opacity={o}
          clicks={clicks}
        />
      )}
    </div>
  )
}
export function Printed({
  title,
  detail,
  night = false,
}: {
  title: string
  detail?: React.ReactNode
  night?: boolean
}) {
  const t = useTime()
  return (
    <div
      style={{
        position: 'absolute',
        left: 149,
        width: 610,
        top: 492,
        transform: 'translateY(-50%)',
        color: night ? '#fffaf3' : ink,
        opacity: step(t, -0.14, 0.45),
        translate: '0 ' + 14 * (1 - step(t, -0.14, 0.62)) + 'px',
      }}
    >
      <div
        style={{ font: 'normal 89px/1.02 ' + display, letterSpacing: '-.052em', textWrap: 'balance' }}
      >
        {title}
      </div>
      {detail && (
        <div
          style={{
            font: '405 32px/1.45 ' + font,
            letterSpacing: '-.025em',
            marginTop: 39,
            color: night ? '#d4cdc5' : '#625e56',
            maxWidth: 555,
            textWrap: 'balance',
          }}
        >
          {detail}
        </div>
      )}
    </div>
  )
}
export function Note({ children, night = false }: { children: React.ReactNode; night?: boolean }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 148,
        bottom: 173,
        fontFamily: font,
        fontSize: 24,
        letterSpacing: '-.015em',
        color: night ? '#cdc6bc' : '#746e65',
      }}
    >
      {children}
    </div>
  )
}
export function Panel({
  children,
  at = 0,
  until = 1000,
  slow = 0.32,
  move = 0,
}: {
  children: React.ReactNode
  at?: number
  until?: number
  slow?: number
  move?: number
}) {
  const t = useTime()
  const show = glide(t, at, at + slow)
  return (
    <AbsoluteFill
      style={{
        opacity: show * (1 - glide(t, until - slow, until)),
        translate: '0 ' + move * (1 - show) + 'px',
      }}
    >
      {children}
    </AbsoluteFill>
  )
}
export function Label({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 62,
        textAlign: 'center',
        fontFamily: font,
        fontSize: 27,
        letterSpacing: '-.015em',
        color: '#665f54',
      }}
    >
      {children}
    </div>
  )
}
