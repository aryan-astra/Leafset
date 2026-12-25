import { AbsoluteFill, Easing, Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { letters } from './Ink'

export const useTime = () => useCurrentFrame() / useVideoConfig().fps
const ease = Easing.bezier(0.38, 0.02, 0.23, 1)
export const ramp = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)))
export const step = (t: number, a: number, b: number) => ease(ramp(t, a, b))
export const font = 'FilmInter, Arial, sans-serif'
export function Face() {
  return (
    <style>
      {'@font-face{font-family:FilmInter;src:url("' +
        staticFile('Inter.woff2') +
        '");font-weight:100 900}'}
    </style>
  )
}
type Path = [number, number, number, number?]
type Shot = [number, string, number?]
type Reveal = {
  file: string
  from: number
  to: number
  x: number
  y: number
  h: number
  w: number
  chars: number
  stops?: number[]
}
function follow(t: number, nodes: Path[]) {
  const i = nodes.findIndex((pt) => pt[0] > t)
  const a = nodes[i === -1 ? nodes.length - 1 : Math.max(0, i - 1)]
  const b = nodes[i] ?? a
  const u = a === b ? 0 : step(t, a[0], b[0])
  return [
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
    (a[3] ?? 1) + ((b[3] ?? 1) - (a[3] ?? 1)) * u,
  ]
}
export function Mouse({
  x,
  y,
  t,
  clicks,
  opacity = 1,
}: {
  x: number
  y: number
  t: number
  clicks: number[]
  opacity?: number
}) {
  const hit = clicks.find((at) => t >= at - 0.082 && t < at + 0.31)
  const u = hit === undefined ? 1 : ramp(t, hit, hit + 0.31)
  const down = hit === undefined ? 0 : step(t, hit - 0.082, hit) * (1 - step(t, hit, hit + 0.145))
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity, pointerEvents: 'none' }}>
      {u < 1 && (
        <div
          style={{
            position: 'absolute',
            width: 68,
            height: 68,
            left: -34,
            top: -34,
            border: '2px solid white',
            boxShadow: '0 1px 4px #0003',
            borderRadius: '50%',
            opacity: 0.56 * (1 - u) ** 1.8,
            scale: 0.25 + u,
          }}
        />
      )}
      <svg
        width="41"
        height="52"
        viewBox="0 0 41 52"
        style={{
          position: 'absolute',
          left: -4,
          top: -4,
          transformOrigin: '4px 4px',
          scale: 1 - down * 0.19,
          filter: 'drop-shadow(0 2px 2px #0007)',
        }}
      >
        <path
          fill="#111214"
          stroke="white"
          strokeWidth="3"
          strokeLinejoin="round"
          d="M4 4L35 28 21.8 29.8 29.8 45 22.2 48.4 14.8 32.8 4 42Z"
        />
      </svg>
    </div>
  )
}
// CSS pixel coordinates measured in the actual 1440 x 900 Leafset viewport.
type FootageProps = {
  shots: Shot[]
  lens: Path[]
  cursor?: Path[]
  hits?: number[]
  reveal?: Reveal
  source?: boolean
  tag?: string
  children?: React.ReactNode
}
export function Footage({
  shots,
  lens,
  cursor,
  hits = [],
  source,
  reveal,
  tag,
  children,
}: FootageProps) {
  const t = useTime()
  const [cx, cy, z] = follow(t, lens)
  const [x, y, opacity] = follow(t, cursor ?? [[0, 0, 0, 0]])
  const l = 960 - cx * z,
    top = 512 - cy * z
  const n = shots.reduce((i, s, k) => (s[0] <= t ? k : i), 0)
  const now = shots[n]
  const fade = now[2] ?? 0
  const factor = fade > 0 ? step(t, now[0], now[0] + fade) : 1
  const style: React.CSSProperties = { position: 'absolute', inset: 0, width: 1440, height: 900 }
  const layer = (i: number, o: number) => (
    <Img key={i} style={{ ...style, opacity: o }} src={staticFile(shots[i][1] + '.png')} />
  )
  const partial = reveal && t >= reveal.from && t < reveal.to + 0.04
  const fraction = partial
    ? Math.floor(reveal.chars * ramp(t, reveal.from, reveal.to)) / reveal.chars
    : 0
  const textEnd = partial
    ? reveal.x + (reveal.stops?.[Math.round(fraction * reveal.chars)] ?? reveal.w * fraction)
    : 0
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      <div
        style={{
          ...style,
          transformOrigin: 'top left',
          transform: 'translate(' + l + 'px,' + top + 'px) scale(' + z + ')',
          overflow: 'hidden',
          width: source ? 703 : 1440,
        }}
      >
        {factor < 1 && n > 0 && layer(n - 1, 1)}
        {layer(n, factor)}
        {partial && (
          <>
            <Img
              src={staticFile(reveal.file + '.png')}
              style={{
                ...style,
                clipPath:
                  'inset(' +
                  reveal.y +
                  'px ' +
                  (1440 - textEnd) +
                  'px ' +
                  (900 - reveal.y - reveal.h) +
                  'px ' +
                  reveal.x +
                  'px)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: textEnd + 1,
                top: reveal.y + 2,
                width: 1.25,
                height: reveal.h - 4,
                background: '#ede9df',
              }}
            />
          </>
        )}
        {children}
      </div>
      {source && (
        <AbsoluteFill
          style={{ background: 'linear-gradient(black,transparent 23%,transparent 83%,black 100%)' }}
        />
      )}
      {cursor && <Mouse x={l + x * z} y={top + y * z} t={t} opacity={opacity} clicks={hits} />}
      {tag && (
        <div
          style={{
            position: 'absolute',
            top: 45,
            right: 65,
            color: '#e4e4e4',
            background: '#0c0d0ed9',
            fontSize: 22,
            letterSpacing: -0.3,
            fontFamily: font,
            padding: '7px 14px',
            borderRadius: 8,
          }}
        >
          {tag}
        </div>
      )}
    </AbsoluteFill>
  )
}

export function Mark({
  width,
  t,
  duration = 1.52,
  color = '#faecd7',
}: {
  width: number
  t: number
  duration?: number
  color?: string
}) {
  return (
    <svg
      viewBox="713 329 798 196"
      width={width}
      fill={color}
      fillRule="evenodd"
      style={{ display: 'block' }}
    >
      {letters.map(([l, x, start], i) => (
        <g key={i} transform={'translate(' + x + ' 0)'}>
          <mask id={'write' + i} maskUnits="userSpaceOnUse" x={700} y={310} width={840} height={240}>
            {l.strokes.map(([path, w, d, delay], j) => {
              const k = step((t * 1600) / duration, start + delay, start + delay + d)
              return (
                <path
                  key={j}
                  d={path}
                  pathLength={1}
                  strokeWidth={w}
                  stroke="white"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="1 1"
                  opacity={Math.min(1, k * 55)}
                  strokeDashoffset={1 - k}
                />
              )
            })}
          </mask>
          <path d={l.outline} mask={'url(#write' + i + ')'} />
        </g>
      ))}
    </svg>
  )
}

export type Line = [number, number, string]
export function Captions({ lines }: { lines: Line[] }) {
  const t = useTime()
  const line = lines.find(([at, end]) => t >= at && t < end)
  if (!line) return null
  const [at, end, words] = line
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 53,
        display: 'flex',
        justifyContent: 'center',
        opacity: step(t, at, at + 0.072) * (1 - step(t, end - 0.085, end)),
      }}
    >
      <span
        style={{
          fontFamily: font,
          fontWeight: 490,
          letterSpacing: '-.018em',
          fontSize: 31,
          lineHeight: '40px',
          textAlign: 'center',
          color: '#fff',
          backgroundColor: 'rgba(17,18,21,.76)',
          backdropFilter: 'blur(12px)',
          boxShadow: 'inset 0 0 0 1px #ffffff16,0 2px 10px #0001',
          borderRadius: 11,
          padding: '8px 17px 9px',
        }}
      >
        {words}
      </span>
    </div>
  )
}
