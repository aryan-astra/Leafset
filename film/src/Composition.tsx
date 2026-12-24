import {
  AbsoluteFill,
  Composition,
  Easing,
  Html5Audio,
  Img,
  Sequence,
  staticFile,
  Track,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import { letters } from './Ink'

const ivory = '#faecd7',
  night = '#090b10',
  ease = Easing.bezier(0.46, 0.02, 0.18, 1)
const smooth = (t: number, a: number, b: number) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))))
const useTime = () => useCurrentFrame() / useVideoConfig().fps
type Point = [number, number, number, number?]
function move(t: number, points: Point[]) {
  let l = points[0],
    r = points[points.length - 1]
  for (const v of points) {
    if (v[0] <= t) l = v
    if (v[0] > t) {
      r = v
      break
    }
  }
  const k = l === r ? 0 : smooth(t, l[0], r[0])
  return [
    l[1] + (r[1] - l[1]) * k,
    l[2] + (r[2] - l[2]) * k,
    (l[3] ?? 1) + ((r[3] ?? 1) - (l[3] ?? 1)) * k,
  ]
}
const file = (s: string) => staticFile(s + '.png')
function Sky({ bright = 1 }: { bright?: number }) {
  const t = useTime()
  return (
    <AbsoluteFill style={{ background: night, overflow: 'hidden' }}>
      <Img
        src={file('paper/sky')}
        style={{
          width: '100%',
          height: '100%',
          opacity: bright,
          transform: 'scale(' + (1.1 + t * 0.00047) + ') translateY(' + -t * 0.027 + '%)',
        }}
      />
      <svg viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: 94 }, (_, i) => (
          <circle
            key={i}
            cx={(Math.sin(i * 132.07) + 1) * 950}
            cy={((i * 119.14) % 1170) - t * (0.35 + (i % 5) * 0.4)}
            r={i % 7 === 1 ? 1.75 : 1.05}
            fill="#f3f4ff"
            opacity={0.39 + 0.25 * Math.sin(i * 11 + t * 0.9)}
          />
        ))}
      </svg>
    </AbsoluteFill>
  )
}
function Signature({ at, top, width }: { at: number; top: number; width: number }) {
  const t = useTime() - at
  return (
    <svg
      viewBox="713 329 798 196"
      style={{ position: 'absolute', left: (1920 - width) / 2, top, width }}
      fill={ivory}
      fillRule="evenodd"
    >
      {letters.map(([l, x, start], i) => (
        <g key={i} transform={'translate(' + x + ' 0)'}>
          <mask id={'ink' + i} maskUnits="userSpaceOnUse" x={700} y={310} width={840} height={240}>
            {l.strokes.map(([path, w, d, delay], j) => {
              const k = smooth(t, (start + delay) * 0.0012, (start + delay + d) * 0.0012)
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
                  opacity={Math.min(1, k * 44)}
                  strokeDashoffset={1 - k}
                />
              )
            })}
          </mask>
          <path d={l.outline} mask={'url(#ink' + i + ')'} />
        </g>
      ))}
    </svg>
  )
}

export function Orbit({ end = false }: { end?: boolean }) {
  const t = useTime(),
    dark = !end,
    a = 590,
    b = 278,
    f = Math.sqrt(a * a - b * b)
  const elapsed = end ? 4 : t
  // Propagate eccentric anomaly from mean anomaly with Kepler's equation.
  const m = -1.05 - (f / a) * Math.sin(1.05) + (end ? t - 10.1 : t - 7.6) * 0.12
  let angle = m
  for (let i = 0; i < 7; i++)
    angle -= (angle + (f / a) * Math.sin(angle) - m) / (1 + (f / a) * Math.cos(angle))
  const x = a * Math.cos(angle),
    y = b * Math.sin(angle)
  const k = smooth(elapsed, 0, 2.1),
    c = dark ? '#efeada' : '#122c4c',
    glow = smooth(elapsed, 0.2, 1.2)
  return (
    <AbsoluteFill style={{ background: dark ? 'transparent' : '#fcfbf7' }}>
      <svg width="1920" height="1080" viewBox="0 0 1920 1080">
        <defs>
          <radialGradient id="sun">
            <stop stopColor="#fff5cf" />
            <stop offset=".14" stopColor="#ffce74" />
            <stop offset=".18" stopColor="#f39e4e" stopOpacity=".42" />
            <stop offset=".5" stopColor="#ee8f44" stopOpacity=".08" />
            <stop offset="1" stopColor="#e9a657" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g transform={'translate(960 522) scale(' + (1 + 0.042 * smooth(t, 0, 8)) + ')'}>
          <g fill="none" stroke={c} strokeWidth="2.6">
            <ellipse
              rx={a}
              ry={b}
              pathLength="1"
              strokeDasharray="1 1"
              strokeDashoffset={1 - k}
              transform="rotate(180)"
            />
            <path
              d={'M' + -f + ' 0 L ' + x + ' ' + y + ' L ' + f + ' 0 Z'}
              strokeWidth="2"
              strokeDasharray="6 7"
              opacity={0.65 * smooth(elapsed, 1.48, 2.5)}
            />
          </g>
          <circle cx={-f} r={126 * glow} fill="url(#sun)" />
          <circle cx={-f} r={19 * glow} fill={dark ? '#ffe4ab' : '#dc9336'} />
          <circle cx={f} r={8 * k} fill={c} />
          <circle cx={x} cy={y} r={14 * k} fill={dark ? '#bfdbff' : '#2f5681'} />
          <g fontFamily="Georgia,serif" fontStyle="italic" fontSize={53} fill={c}>
            <text x={x + 18} y={y - 26} opacity={smooth(elapsed, 2, 2.6)}>
              P
            </text>
            <text x={-f - 25} y={82} opacity={smooth(elapsed, 2.8, 3.4)}>
              F₁
            </text>
            <text x={f - 25} y={82} opacity={end ? smooth(t, 9.12, 9.75) : 0}>
              F₂
            </text>
            <text
              x={-f + 8}
              y={-56}
              fontSize={36}
              fontStyle="normal"
              fontFamily="Inter"
              opacity={smooth(elapsed, 0.8, 1.5)}
            >
              Sun
            </text>
          </g>
          {!end && (
            <g opacity={smooth(t, 3.5, 4.4) * (1 - smooth(t, 6.4, 7.4))} fill={c}>
              <path d="M-11 0h22 M0 -11v22" stroke={c} strokeWidth="2" />
              <text y="64" textAnchor="middle" fontSize="32">
                Centre
              </text>
            </g>
          )}
        </g>
      </svg>
    </AbsoluteFill>
  )
}
function Pointer({
  x,
  y,
  t,
  clicks,
  visible,
}: {
  x: number
  y: number
  t: number
  clicks: number[]
  visible: number
}) {
  let beat = 20
  for (const s of clicks) if (t >= s - 0.08) beat = t - s
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity: visible }}>
      {beat >= 0 && beat < 0.52 && (
        <div
          style={{
            position: 'absolute',
            left: -40,
            top: -40,
            width: 80,
            height: 80,
            borderRadius: '50%',
            background: '#8cb9ff29',
            border: '3px solid #91b6e3',
            opacity: 1 - beat / 0.52,
            transform: 'scale(' + (0.28 + 1.09 * smooth(beat, 0, 0.52)) + ')',
          }}
        />
      )}
      <svg
        width="42"
        height="54"
        viewBox="0 0 42 54"
        style={{
          position: 'absolute',
          left: -5,
          top: -4,
          transformOrigin: '4px 4px',
          transform: 'scale(' + (1 - 0.18 * Math.exp(-160 * beat * beat)) + ')',
          filter: 'drop-shadow(0 2px 2px #0006)',
        }}
      >
        <path
          d="M5 4L35 32L21 32L28 47L20 50L13 35L5 44Z"
          fill="#11141a"
          stroke="#fff"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
type Take = [number, string, number?]
type ScreenProps = {
  shots: Take[]
  camera: Point[]
  pointer?: Point[]
  clicks?: number[]
  show?: [number, number]
  drag?: boolean
  entry?: number
  exit?: number
}
function Screen({
  shots,
  camera,
  pointer,
  clicks = [],
  show,
  drag = false,
  entry = 0,
  exit = 100,
}: ScreenProps) {
  const t = useTime(),
    [cx, cy, z] = move(t, camera),
    [x, y] = move(t, pointer ?? [[0, 0, 0]])
  const a = 960 - cx * z,
    d = 540 - cy * z
  const amount = smooth(t, 15.1, 16.95)
  return (
    <AbsoluteFill
      style={{
        opacity: (entry ? smooth(t, entry - 0.01, entry + 0.4) : 1) * (1 - smooth(t, exit, exit + 0.45)),
      }}
    >
      <div
        style={{
          position: 'absolute',
          width: 1440,
          height: 900,
          backgroundColor: 'black',
          borderRadius: 16,
          overflow: 'hidden',
          outline: '1px solid #ffffff28',
          boxShadow: '0 18px 56px #0005',
          transformOrigin: '0 0',
          transform: 'translate(' + a + 'px,' + d + 'px) scale(' + z + ')',
        }}
      >
        {shots.map(([at, source, duration], i) => {
          const later = shots[i + 1]
          if (t < at - 0.01 || (later && t > later[0] + (later[2] ?? 0.2) + 0.05)) return null
          return (
            <Img
              key={i}
              src={file(source)}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                opacity: i ? smooth(t, at, at + (duration ?? 0.2)) : 1,
              }}
            />
          )
        })}
        {drag && amount > 0 && <Drag amount={amount} />}
      </div>
      {pointer && (
        <Pointer
          t={t}
          x={a + z * x}
          y={d + z * y}
          clicks={clicks}
          visible={
            show ? smooth(t, show[0], show[0] + 0.28) * (1 - smooth(t, show[1], show[1] + 0.22)) : 1
          }
        />
      )}
    </AbsoluteFill>
  )
}
function Drag({ amount }: { amount: number }) {
  const boundary = 809 - 123 * amount,
    scale = (1433 - boundary) / 624
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: boundary - 10,
          top: 0,
          width: 10,
          height: 900,
          background: '#090a0c',
          borderLeft: '1px solid #303239',
        }}
      >
        <div
          style={{ margin: '390px auto', width: 3, height: 88, borderRadius: 3, background: '#becbe0' }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          left: boundary,
          top: 6,
          width: 1433 - boundary,
          height: 888,
          borderRadius: 10,
          overflow: 'hidden',
          background: 'white',
        }}
      >
        <Img
          src={file('paper/workspace')}
          style={{
            position: 'absolute',
            width: 1440,
            left: -809,
            top: -6,
            transform: 'scale(' + scale + ')',
            transformOrigin: '809px 86px',
          }}
        />
        <Img
          src={file('paper/wide')}
          style={{
            position: 'absolute',
            width: 1440,
            right: -7,
            top: -6,
            opacity: smooth(amount, 0.88, 1),
          }}
        />
      </div>
    </>
  )
}
function Panel({
  name,
  title,
  detail,
  top = 450,
  scale = 1.7,
  x = 1395,
  clip = 414,
  height = 520,
  from = 0,
  to = 20,
}: {
  name: string
  title: string
  detail?: string
  top?: number
  scale?: number
  x?: number
  clip?: number
  height?: number
  from?: number
  to?: number
}) {
  const t = useTime(),
    k = smooth(t, from, from + 0.53),
    o = smooth(t, to - 0.32, to)
  if (t < from || t > to) return null
  return (
    <AbsoluteFill
      style={{ opacity: k * (1 - o), transform: 'translateY(' + (25 * (1 - k) - 10 * o) + 'px)' }}
    >
      <div
        style={{
          position: 'absolute',
          left: 128,
          top: 540,
          transform: 'translateY(-50%)',
          maxWidth: 825,
        }}
      >
        <div
          style={{
            fontSize: 83,
            lineHeight: 1.08,
            fontWeight: 480,
            color: ivory,
            letterSpacing: '-.062em',
            whiteSpace: 'pre-line',
          }}
        >
          {title}
        </div>
        {detail && (
          <div
            style={{
              fontSize: 36,
              lineHeight: 1.38,
              fontWeight: 410,
              color: '#b9bdc4',
              letterSpacing: '-.025em',
              marginTop: 28,
              whiteSpace: 'pre-line',
            }}
          >
            {detail}
          </div>
        )}
      </div>
      <div
        style={{
          position: 'absolute',
          left: x - (clip * scale) / 2,
          top: 540 - (height * scale) / 2,
          width: clip,
          height,
          background: '#181819',
          overflow: 'hidden',
          borderRadius: 17,
          transformOrigin: '0 0',
          outline: '1px solid #ffffff29',
          transform: 'scale(' + scale + ')',
        }}
      >
        <Img
          src={file(name)}
          style={{
            position: 'absolute',
            width: 1440,
            left: -(720 - clip / 2),
            top: -(top - height / 2),
          }}
        />
      </div>
    </AbsoluteFill>
  )
}

function Open() {
  const t = useTime()
  return (
    <>
      <div style={{ opacity: 1 - smooth(t, 7.1, 8.15) }}>
        <Orbit />
      </div>
      {t > 7 && t < 13.8 && (
        <Screen
          entry={7.1}
          exit={13.05}
          shots={[[0, 'paper/workspace']]}
          camera={[
            [7, 1121, 407, 3.68],
            [8.25, 1121, 407, 3.59],
            [9.1, 1121, 407, 3.51],
            [11.8, 720, 450, 1.054],
            [13.8, 720, 450, 1.01],
          ]}
        />
      )}
      <Signature at={13.35} top={366} width={786} />
      <div
        style={{
          position: 'absolute',
          width: '100%',
          textAlign: 'center',
          top: 604 + 18 * (1 - smooth(t, 14.95, 15.83)),
          opacity: smooth(t, 14.95, 15.83),
          fontSize: 46,
          letterSpacing: '-.04em',
          color: '#d2d1d0',
        }}
      >
        A local-first LaTeX workspace
      </div>
    </>
  )
}
function Library() {
  const t = useTime()
  return (
    <>
      <Screen
        entry={0.01}
        exit={4.7}
        shots={[[0, 'paper/welcome']]}
        camera={[
          [0, 720, 450, 1.24],
          [1.34, 720, 450, 1.34],
          [3.98, 720, 465, 2.2],
        ]}
        pointer={[
          [1, 890, 606],
          [3.55, 741, 580],
          [4.6, 740, 580],
        ]}
        clicks={[4.38]}
        show={[1, 4.8]}
      />
      {t >= 4.65 && t < 8.4 && (
        <Screen
          entry={4.66}
          exit={8}
          shots={[
            [0, 'library/templates'],
            [6.55, 'library/new-project'],
          ]}
          camera={[
            [4.65, 646, 245, 1.57],
            [6.36, 706, 240, 1.74],
            [7.28, 720, 450, 2.28],
            [8.4, 720, 450, 2.31],
          ]}
          pointer={[
            [4.82, 872, 343],
            [6.1, 608, 224],
            [6.62, 608, 224],
          ]}
          clicks={[6.51]}
          show={[5.1, 6.63]}
        />
      )}
      <Panel
        from={8}
        to={11.6}
        name="library/import"
        title={'Bring your own\nproject.'}
        detail={'Import a ZIP, a folder, individual files\nor a reference PDF.'}
        scale={1.94}
        height={466}
      />
      {t >= 11.3 && (
        <Screen
          entry={11.31}
          shots={[
            [0, 'library/gallery'],
            [12.95, 'library/starred'],
            [14.34, 'library/search'],
            [15.9, 'library/gallery'],
            [18.6, 'paper/workspace', 0.32],
          ]}
          camera={[
            [11.3, 660, 287, 1.45],
            [12.56, 338, 178, 2.02],
            [13.6, 368, 179, 2.12],
            [14.8, 692, 153, 2.01],
            [15.69, 694, 153, 2.01],
            [16.85, 374, 205, 2.33],
            [18.38, 374, 205, 2.42],
            [19.42, 720, 450, 1.066],
          ]}
          pointer={[
            [11.6, 328, 156],
            [12.74, 76, 92],
            [13.5, 76, 92],
            [14.5, 795, 43],
            [15.4, 789, 43],
            [17, 326, 258],
            [18.5, 322, 268],
          ]}
          clicks={[12.93, 18.51]}
          show={[11.75, 18.66]}
        />
      )}
    </>
  )
}
function Desk() {
  return (
    <Screen
      shots={[
        [0, 'paper/workspace'],
        [2.95, 'paper/outline', 0.12],
        [10.64, 'paper/sync', 0.14],
      ]}
      camera={[
        [0, 720, 450, 1.066],
        [0.32, 720, 450, 1.066],
        [1.93, 268, 301, 2.79],
        [3.6, 268, 301, 2.79],
        [4.95, 826, 423, 1.39],
        [6.4, 1111, 343, 1.93],
        [8.5, 1111, 343, 1.95],
        [10.1, 1097, 270, 2.63],
        [10.77, 1097, 270, 2.63],
        [11.95, 448, 342, 2.38],
        [12.65, 448, 342, 2.38],
        [14.1, 720, 450, 1.1],
        [18.95, 720, 450, 1.075],
      ]}
      pointer={[
        [0.28, 398, 233],
        [1.84, 72, 314],
        [2.55, 81, 343],
        [3.6, 81, 343],
        [5.1, 985, 358],
        [7.1, 1096, 439],
        [9.97, 936, 231],
        [10.71, 936, 231],
        [11.95, 517, 361],
        [13.4, 731, 370],
        [14.79, 804, 430],
        [15.1, 804, 430],
        [16.95, 681, 430],
        [18.2, 680, 427],
      ]}
      clicks={[2.93, 10.38, 10.6, 15.05]}
      show={[0.49, 17.7]}
      drag
    />
  )
}
function Geometry() {
  const t = useTime()
  return (
    <>
      <div style={{ opacity: 1 - smooth(t, 10.23, 10.86) }}>
        <Screen
          shots={[[0, 'paper/wide']]}
          camera={[
            [0, 720, 450, 1.075],
            [1.65, 1061, 457, 2.76],
            [3.7, 1061, 457, 2.92],
            [5.29, 1027, 454, 3.24],
            [7.7, 1027, 454, 3.25],
            [9.2, 366, 345, 2.43],
            [10.4, 366, 345, 2.43],
          ]}
          pointer={[
            [2.1, 1225, 447],
            [4.21, 1085, 476],
            [5.43, 872, 471],
            [7.36, 875, 475],
            [9.39, 304, 353],
          ]}
          show={[2.23, 9.97]}
        />
      </div>
      {t > 10.3 && (
        <Screen
          entry={10.34}
          shots={[
            [0, 'paper/references'],
            [11.77, 'paper/reference-match', 0.08],
            [13.35, 'detail/cite', 0.2],
            [16.36, 'detail/workspace', 0.23],
          ]}
          camera={[
            [10.4, 720, 450, 2.43],
            [11.72, 720, 450, 2.69],
            [13.22, 720, 450, 2.69],
            [14.1, 433, 351, 2.6],
            [15, 433, 351, 2.65],
            [16.24, 903, 122, 2.7],
            [16.52, 903, 122, 2.65],
            [17.57, 1104, 294, 2.1],
            [19.48, 1104, 294, 2.2],
          ]}
          pointer={[
            [10.52, 847, 526],
            [11.47, 593, 435],
            [12.72, 596, 493],
            [13.31, 596, 493],
            [14.2, 453, 391],
            [16.11, 844, 27],
            [16.58, 844, 27],
            [17.71, 1134, 328],
          ]}
          clicks={[13.29, 16.29]}
          show={[10.57, 17.9]}
        />
      )}
    </>
  )
}
function Build() {
  const t = useTime()
  return (
    <>
      <Panel
        from={0}
        to={2.72}
        name="paper/project"
        height={424}
        title={'Choose your\ncompiler.'}
        detail="pdfLaTeX  ·  XeLaTeX  ·  LuaLaTeX"
        scale={1.82}
      />
      {t >= 2.4 && (
        <Screen
          entry={2.41}
          shots={[
            [0, 'detail/workspace'],
            [3.72, 'paper/auto', 0.08],
            [5.08, 'detail/typo'],
            [6.38, 'detail/error'],
            [11.55, 'detail/undo', 0.13],
            [13.15, 'detail/fixed'],
            [15.8, 'detail/compare'],
          ]}
          camera={[
            [2.4, 966, 98, 3.3],
            [4.56, 945, 89, 3.55],
            [5.55, 418, 356, 2.8],
            [6.07, 418, 356, 2.79],
            [7.43, 997, 320, 1.72],
            [8.93, 997, 320, 1.73],
            [9.89, 997, 155, 2.57],
            [10.33, 997, 155, 2.57],
            [11.23, 558, 149, 2.69],
            [11.75, 558, 149, 2.69],
            [12.67, 874, 156, 2.59],
            [13.24, 874, 156, 2.59],
            [14.67, 720, 450, 1.07],
            [15.56, 720, 450, 1.07],
            [16.89, 1190, 157, 2.37],
            [17.74, 1190, 157, 2.37],
            [19.49, 720, 450, 1.075],
          ]}
          pointer={[
            [2.66, 1038, 95],
            [3.46, 934, 28],
            [4.56, 934, 28],
            [5.79, 322, 357],
            [7.7, 967, 158],
            [9.83, 1048, 101],
            [10.25, 1048, 101],
            [11.26, 644, 74],
            [11.67, 644, 74],
            [12.62, 842, 27],
            [13.18, 842, 27],
            [14.66, 297, 213],
            [15.64, 101, 207],
            [17.18, 1309, 25],
            [18.07, 1309, 25],
          ]}
          clicks={[3.68, 11.46, 13.06, 15.68]}
          show={[2.8, 18.23]}
        />
      )}
    </>
  )
}
function Chat() {
  const t = useTime()
  return (
    <>
      <Screen
        exit={9.53}
        shots={[
          [0, 'detail/workspace'],
          [0.64, 'paper/ask'],
          [1.22, 'paper/chat', 0.14],
          [2.58, 'main/answer', 0.15],
          [4.69, 'main/highlight'],
          [6.77, 'main/prompt', 0.16],
        ]}
        camera={[
          [0, 720, 450, 1.075],
          [1.41, 485, 673, 2.16],
          [2.34, 485, 691, 2.27],
          [3.12, 502, 181, 2.74],
          [4.36, 502, 181, 2.74],
          [5.27, 499, 346, 2.99],
          [5.92, 499, 346, 3.01],
          [6.5, 621, 127, 2.7],
          [7.44, 491, 725, 2.56],
          [9.39, 491, 725, 2.59],
        ]}
        pointer={[
          [0, 378, 140],
          [0.49, 244, 74],
          [0.85, 244, 74],
          [2.11, 756, 850],
          [2.64, 756, 850],
          [3.74, 682, 241],
          [4.82, 265, 340],
          [5.73, 569, 339],
          [6.38, 700, 73],
          [6.74, 703, 73],
          [8.72, 760, 856],
          [9.36, 760, 856],
        ]}
        clicks={[0.6, 2.55, 6.71, 9.33]}
        show={[0.05, 9.49]}
      />
      <Panel
        from={9.32}
        to={13.76}
        name="main/outgoing"
        title={'Review what\nyou share.'}
        detail={'Copy the prompt to your AI app.\nPaste its suggestion back into Leafset.'}
        height={480}
        scale={1.84}
      />
      {t >= 13.4 && (
        <Screen
          entry={13.46}
          shots={[
            [0, 'main/edit'],
            [18.53, 'main/after', 0.1],
          ]}
          camera={[
            [13.46, 507, 345, 2.49],
            [15.39, 507, 345, 2.77],
            [16.46, 500, 735, 2.67],
            [18.42, 500, 735, 2.69],
            [19.45, 491, 351, 2.55],
          ]}
          pointer={[
            [14, 423, 393],
            [15.36, 555, 380],
            [16.65, 452, 804],
            [18.15, 731, 854],
            [18.8, 731, 854],
          ]}
          clicks={[18.43]}
          show={[14, 18.66]}
        />
      )}
    </>
  )
}
function Tools() {
  const t = useTime()
  return (
    <>
      {t < 10.98 && (
        <AbsoluteFill style={{ opacity: 1 - smooth(t, 10.22, 10.93) }}>
          <div
            style={{
              position: 'absolute',
              top: 231,
              left: 139,
              width: 1642,
              height: 300,
              overflow: 'hidden',
              borderRadius: 36,
              background: '#111',
              outline: '1px solid #ffffff21',
              transform: 'translateY(' + (1 - smooth(t, 0, 0.61)) * 20 + 'px)',
            }}
          >
            {['Manual', 'Assisted', 'Autopilot'].map((n, i) => (
              <Img
                key={n}
                src={file('detail/' + n)}
                style={{
                  position: 'absolute',
                  width: 1440 * 2.83,
                  left: -214 * 2.83,
                  top: -775 * 2.83,
                  opacity: i === 0 ? 1 : smooth(t, i === 1 ? 2.63 : 5.92, i === 1 ? 2.84 : 6.15),
                }}
              />
            ))}
          </div>
          {['Manual', 'Assisted', 'Autopilot'].map((n, i) => {
            const a = [0, 2.63, 5.92][i],
              b = [2.63, 5.92, 10.78][i]
            const s = smooth(t, a, a + 0.44)
            return (
              <div
                key={n}
                style={{
                  position: 'absolute',
                  left: 142 + i * 561,
                  top: 635,
                  width: 530,
                  opacity: 0.46 + 0.54 * s * (1 - smooth(t, b, b + 0.29)),
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '95%',
                    height: 2,
                    background: '#ffffff2e',
                  }}
                />
                <div style={{ background: ivory, height: 3, width: 95 * smooth(t, a, b) + '%' }} />
                <div
                  style={{
                    fontSize: 53,
                    letterSpacing: '-.052em',
                    fontWeight: 480,
                    margin: '25px 0 14px',
                  }}
                >
                  {n}
                </div>
                <div
                  style={{
                    fontSize: 32,
                    letterSpacing: '-.026em',
                    color: '#d2d4d9',
                    maxWidth: 484,
                    lineHeight: 1.3,
                  }}
                >
                  {
                    [
                      'Choose each change.',
                      'Review a set of suggestions.',
                      'Apply validated edits on supported connections.',
                    ][i]
                  }
                </div>
              </div>
            )
          })}
        </AbsoluteFill>
      )}
      {t >= 10.46 && (
        <Screen
          entry={10.47}
          shots={[
            [0, 'detail/sketch'],
            [13.16, 'detail/trace', 0.15],
            [15.48, 'detail/drawing', 0.19],
            [16.64, 'detail/Assisted', 0.24],
          ]}
          camera={[
            [10.5, 720, 450, 1.41],
            [11.78, 720, 374, 1.94],
            [12.83, 720, 395, 2.05],
            [14.23, 720, 580, 1.92],
            [15.42, 720, 580, 1.92],
            [16.1, 510, 416, 1.78],
            [17.29, 440, 771, 2.87],
            [19.47, 425, 772, 2.98],
          ]}
          pointer={[
            [11.31, 807, 402],
            [12.88, 737, 501],
            [13.35, 737, 501],
            [14.96, 725, 751],
            [15.47, 725, 751],
            [16.02, 477, 504],
            [17.54, 307, 855],
            [18.72, 308, 855],
          ]}
          clicks={[13.09, 15.43]}
          show={[11.37, 18.87]}
        />
      )}
    </>
  )
}
function Links() {
  const t = useTime()
  return (
    <>
      <Panel
        name="library/ollama"
        title="Run a local model."
        detail="Connect Ollama or LM Studio."
        height={309}
        scale={1.92}
        to={2.52}
      />
      {t >= 2.18 && t < 7.61 && (
        <Screen
          entry={2.19}
          exit={7.16}
          shots={[
            [0, 'main/question'],
            [4.38, 'library/settings'],
          ]}
          camera={[
            [2.2, 720, 451, 1.92],
            [3.96, 720, 388, 2.36],
            [4.86, 720, 480, 1.92],
            [6.6, 720, 574, 2.41],
            [7.38, 720, 576, 2.39],
          ]}
          pointer={[
            [2.3, 837, 376],
            [3.76, 595, 475],
            [4.42, 595, 478],
            [6.37, 725, 678],
          ]}
          show={[2.55, 4.25]}
        />
      )}
      <Panel
        name="library/connections"
        title="Your API keys."
        detail="Connect a provider in the local edition."
        height={337}
        from={7}
        to={9.46}
        scale={1.94}
      />
      <Panel
        name="paper/mcp"
        title="Local agents."
        detail="Grant MCP access to this project."
        height={207}
        from={9.21}
        to={11.22}
        scale={1.98}
      />
      {t > 10.91 && (
        <Screen
          entry={10.92}
          shots={[
            [0, 'library/routing'],
            [15.71, 'peers/history-before'],
            [17.95, 'peers/history-after', 0.13],
          ]}
          camera={[
            [10.92, 720, 470, 1.99],
            [12.52, 720, 502, 2.95],
            [15.01, 720, 516, 2.95],
            [15.88, 720, 450, 2.18],
            [18.95, 720, 453, 2.48],
          ]}
          pointer={[
            [11.4, 850, 426],
            [12.65, 813, 472],
            [13.1, 813, 472],
            [14.32, 812, 522],
            [15.3, 812, 522],
            [16.7, 651, 465],
            [17.71, 647, 467],
            [18.66, 652, 507],
          ]}
          clicks={[17.9]}
          show={[11.55, 18.95]}
        />
      )}
    </>
  )
}
function Live() {
  const t = useTime()
  return (
    <>
      <Panel
        name="peers/invite"
        title={'Invite a\ncoauthor.'}
        detail="Send an invitation privately."
        height={359}
        to={2.55}
        scale={1.9}
      />
      <Panel
        name="peers/join"
        title={'Confirm the\nconnection.'}
        detail="Approve the reply before sharing."
        height={455}
        from={2.31}
        to={4.86}
        scale={1.78}
      />
      {t >= 4.57 && (
        <Screen
          entry={4.58}
          exit={19}
          shots={[
            [0, 'peers/connected'],
            [7.03, 'peers/select'],
            [9.36, 'peers/comment-empty'],
            [10.24, 'peers/comment-write', 0.1],
            [12.55, 'peers/comment-posted'],
            [13, 'peers/peer-edit'],
            [14.89, 'peers/resolve-before'],
            [16.55, 'peers/resolve-after'],
            [17.59, 'final/workspace', 0.31],
          ]}
          camera={[
            [4.57, 720, 450, 1.85],
            [6.75, 720, 342, 2.7],
            [7.62, 352, 364, 2.28],
            [9, 350, 353, 2.49],
            [9.8, 720, 450, 2.23],
            [11.82, 720, 483, 2.48],
            [12.65, 720, 474, 2.49],
            [13.48, 322, 385, 2.71],
            [14.45, 321, 379, 2.72],
            [15.37, 720, 520, 2.03],
            [16.57, 720, 548, 2.35],
            [17.38, 720, 441, 2.25],
            [18.24, 1120, 420, 3.0],
            [19.45, 1120, 420, 3.16],
          ]}
          pointer={[
            [7.15, 72, 351],
            [8.45, 328, 347],
            [9.04, 564, 34],
            [9.26, 564, 34],
            [10.24, 717, 515],
            [12.06, 745, 585],
            [12.6, 745, 585],
            [13.82, 502, 391],
            [14.3, 510, 389],
            [15.97, 855, 587],
            [16.5, 855, 587],
          ]}
          clicks={[9.23, 12.48, 16.45]}
          show={[7.3, 16.75]}
        />
      )}
    </>
  )
}
function Settings() {
  return (
    <>
      <Screen
        exit={10.71}
        shots={[
          [0, 'library/list'],
          [1.44, 'library/batch', 0.12],
          [4.85, 'library/settings'],
          [6.6, 'library/portraits'],
          [8.05, 'library/themes'],
          [9.54, 'library/hanami-settings'],
          [10.13, 'library/hanami'],
        ]}
        camera={[
          [0, 720, 450, 1.07],
          [1.34, 477, 179, 2.16],
          [3.15, 438, 115, 2.98],
          [4.53, 438, 115, 2.98],
          [5.25, 720, 450, 1.86],
          [6.23, 720, 391, 2.23],
          [7.52, 720, 296, 2.57],
          [8.74, 720, 389, 2.41],
          [9.83, 720, 385, 2.38],
          [10.67, 1162, 710, 2.16],
        ]}
        pointer={[
          [0.43, 397, 198],
          [1.24, 252, 131],
          [1.81, 251, 227],
          [3.46, 489, 40],
          [4.42, 489, 40],
          [5.74, 843, 404],
          [6.53, 863, 298],
          [7.64, 786, 316],
          [8.98, 865, 337],
          [9.86, 860, 332],
        ]}
        clicks={[1.39, 1.76, 6.55, 9.49]}
        show={[0.49, 9.77]}
      />
      <Panel
        name="library/storage"
        title={'Back up your\nprojects.'}
        detail={'Choose a local or synced folder.'}
        from={10.79}
        to={14.79}
        height={398}
        scale={1.92}
      />
      <Panel
        name="library/drive"
        title={'Connect your\nown storage.'}
        detail={'Google Drive, Dropbox and OneDrive\nin the local edition.'}
        from={14.48}
        to={19.5}
        height={676}
        scale={1.39}
      />
    </>
  )
}
function Phones() {
  const t = useTime()
  return (
    <AbsoluteFill style={{ opacity: 1 - smooth(t, 3.56, 4.17) }}>
      {['final/phone-Source', 'final/phone-PDF', 'main/phone-Chat'].map((fileName, i) => {
        const offset = [0.01, 0.56, 1.1][i],
          s = smooth(t, offset, offset + 0.64),
          k = 1 + 0.025 * smooth(t, offset, offset + 2.91)
        return (
          <div
            key={fileName}
            style={{
              position: 'absolute',
              left: 246 + i * 505,
              top: 83 + 75 * (1 - s),
              transform: 'scale(' + k + ')',
              border: '2px solid #ffffff38',
              borderRadius: 28,
              overflow: 'hidden',
              width: 423,
              height: 914,
              opacity: s,
              background: 'black',
            }}
          >
            <Img src={file(fileName)} style={{ width: '100%' }} />
          </div>
        )
      })}
    </AbsoluteFill>
  )
}
function End() {
  const t = useTime()
  return (
    <>
      {t < 4.2 && <Phones />}
      {t > 3.74 && t < 9.6 && (
        <Screen
          entry={3.75}
          exit={8.8}
          shots={[
            [0, 'library/hanami-settings'],
            [5.04, 'library/storage'],
            [6.33, 'final/workspace'],
          ]}
          camera={[
            [3.75, 720, 376, 2.02],
            [4.81, 720, 376, 2.08],
            [5.46, 720, 448, 2.24],
            [6.03, 720, 448, 2.23],
            [6.91, 720, 450, 1.06],
            [7.35, 720, 450, 1.1],
            [8.28, 1191, 153, 2.79],
            [8.86, 1191, 153, 2.79],
          ]}
          pointer={[
            [6.56, 906, 362],
            [8.16, 1417, 27],
            [8.66, 1417, 27],
          ]}
          show={[6.62, 8.65]}
          clicks={[8.5]}
        />
      )}
      {t > 8.78 && t < 12.98 && (
        <div style={{ opacity: smooth(t, 8.78, 9.23) * (1 - smooth(t, 12.21, 12.98)) }}>
          <Orbit end />
        </div>
      )}
      <Signature at={12.37} top={227} width={738} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: smooth(t, 13.36, 14.04),
          transform: 'translateY(' + (1 - smooth(t, 13.36, 14.04)) * 20 + 'px)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 478,
            textAlign: 'center',
            width: '100%',
            fontSize: 67,
            fontWeight: 460,
            letterSpacing: '-.052em',
          }}
        >
          leafset.pages.dev
        </div>
        <div
          style={{
            position: 'absolute',
            top: 684,
            left: 380,
            right: 380,
            height: 1,
            background: '#ffffff42',
          }}
        />
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            top: 738,
            left: 250,
            right: 250,
            justifyContent: 'center',
            gap: 86,
            fontSize: 35,
            letterSpacing: '-.031em',
            color: '#e5e4e1',
          }}
        >
          <span style={{ opacity: smooth(t, 14.1, 14.7) }}>github.com/aryan-astra/Leafset</span>
          <span style={{ opacity: smooth(t, 14.44, 15.11) }}>buymeacoffee.com/ryanlovescaffeine</span>
        </div>
      </div>
      <AbsoluteFill style={{ background: '#030407', opacity: smooth(t, 21.86, 23.06) }} />
    </>
  )
}
function Commands() {
  const t = useTime()
  return (
    <>
      <Panel
        name="paper/literature"
        title="Find literature."
        detail={'Search Crossref or arXiv.\nAdd a result to your bibliography.'}
        height={244}
        clip={528}
        scale={1.57}
        x={1366}
        to={5.12}
      />
      {t > 4.8 && t < 14.24 && (
        <Screen
          entry={4.81}
          exit={13.71}
          shots={[
            [0, 'detail/zoom-in'],
            [9.51, 'detail/zoomed', 0.15],
          ]}
          camera={[
            [4.81, 720, 450, 1.1],
            [6.32, 486, 382, 1.87],
            [7, 486, 382, 1.9],
            [8.21, 495, 737, 2.59],
            [9.3, 495, 737, 2.59],
            [10.2, 720, 450, 1.12],
            [11.12, 720, 450, 1.12],
            [12.2, 1095, 134, 2.55],
            [13.48, 1095, 134, 2.61],
          ]}
          pointer={[
            [6, 444, 461],
            [7.95, 329, 802],
            [9.18, 753, 851],
            [9.53, 753, 851],
            [11.99, 1164, 65],
          ]}
          clicks={[9.48]}
          show={[6, 12.39]}
        />
      )}
      <Panel
        name="detail/batch"
        title={'Review before\nyou download.'}
        detail={'Export numbered copies in one ZIP.\nYour source stays unchanged.'}
        height={243}
        scale={1.98}
        from={13.72}
        to={19.5}
      />
    </>
  )
}
const Film = () => {
  const { fps } = useVideoConfig()
  return (
    <AbsoluteFill style={{ fontFamily: 'Inter,Arial,sans-serif', background: night, color: ivory }}>
      <style>
        {'@font-face{font-family:Inter;src:url("' +
          staticFile('Inter.woff2') +
          '") format("woff2");font-weight:100 900}'}
      </style>
      <Sky bright={0.88} />
      <Html5Audio src={staticFile('mix.wav')} name="Narration, score and foley" />
      <Track name="Leafset">
        <Sequence name="An orbital question" from={0} durationInFrames={19.5 * fps}>
          <Open />
        </Sequence>
        <Sequence name="Your library" from={19.5 * fps} durationInFrames={19.5 * fps}>
          <Library />
        </Sequence>
        <Sequence name="Source and preview" from={39 * fps} durationInFrames={19.5 * fps}>
          <Desk />
        </Sequence>
        <Sequence name="The two foci" from={58.5 * fps} durationInFrames={19.5 * fps}>
          <Geometry />
        </Sequence>
        <Sequence name="Build locally" from={78 * fps} durationInFrames={19.5 * fps}>
          <Build />
        </Sequence>
        <Sequence name="Assisted review" from={97.5 * fps} durationInFrames={19.5 * fps}>
          <Chat />
        </Sequence>
        <Sequence name="Editing modes and input" from={117 * fps} durationInFrames={19.5 * fps}>
          <Tools />
        </Sequence>
        <Sequence name="Models and checkpoints" from={136.5 * fps} durationInFrames={19.5 * fps}>
          <Links />
        </Sequence>
        <Sequence name="Search and commands" from={156 * fps} durationInFrames={19.5 * fps}>
          <Commands />
        </Sequence>
        <Sequence name="Live collaboration" from={175.5 * fps} durationInFrames={19.5 * fps}>
          <Live />
        </Sequence>
        <Sequence name="Settings and storage" from={195 * fps} durationInFrames={19.5 * fps}>
          <Settings />
        </Sequence>
        <Sequence name="The finished paper" from={214.5 * fps} durationInFrames={23 * fps}>
          <End />
        </Sequence>
      </Track>
    </AbsoluteFill>
  )
}
export const MyComposition = () => (
  <Composition
    id="Leafset"
    component={Film}
    width={1920}
    height={1080}
    fps={24}
    durationInFrames={5700}
  />
)
