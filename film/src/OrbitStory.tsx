import { AbsoluteFill, Img, staticFile } from 'remotion'
import { font, Mark, Mouse, step, ramp, useTime } from './Footage'

export function OrbitStory() {
  const t = useTime()
  // Vary eccentricity while widening the figure. Solve Kepler's equation
  // for the point on each instantaneous ellipse, in screen coordinates.
  const e = 0.78 * step(t, 0.48, 2.14)
  const a = 405 + 125 * step(t, 0.51, 2.18)
  const b = a * Math.sqrt(1 - e * e)
  const focus = a * e
  const m = -2.95 + 1.749 * t
  let u = m
  for (let i = 0; i < 7; i++) u -= (u - e * Math.sin(u) - m) / (1 - e * Math.cos(u))
  const x = -a * Math.cos(u),
    y = -b * Math.sin(u)
  const show = step(t, 0.13, 0.78)
  return (
    <AbsoluteFill style={{ background: '#fbf9f4', color: '#191a1c' }}>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        <g transform="translate(960 476)">
          <ellipse rx={a} ry={b} stroke="#c8c9c9" strokeWidth={1.6} fill="none" />
          <ellipse
            rx={a}
            ry={b}
            stroke="#1a2940"
            strokeWidth="2.8"
            fill="none"
            pathLength="1"
            strokeDasharray="1 1"
            strokeDashoffset={1 - step(t, -0.06, 0.88)}
          />
          <g opacity={show}>
            <path
              d={'M' + -focus + ' 0 L' + x + ' ' + y + ' L' + focus + ' 0 Z'}
              stroke="#818b9a"
              fill="none"
              strokeDasharray="6 7"
              strokeWidth="1.8"
            />
            <circle cx={-focus} r="19" fill="#eb983a" />
            <circle cx={focus} r="6" fill="#222735" opacity={step(t, 0.6, 1.1)} />
            <text
              x={x + 20}
              y={y - 18}
              fill="#2d537d"
              style={{ fontFamily: 'Georgia', fontSize: 34, fontStyle: 'italic' }}
              opacity={step(t, 1.81, 2.15)}
            >
              P
            </text>
            <circle cx={x} cy={y} r="14" fill="#2d537d" stroke="#fbf9f4" strokeWidth="4" />
            <text
              y="66"
              x={-focus}
              textAnchor="middle"
              fill="#222735"
              style={{ fontFamily: 'Georgia', fontSize: 34, fontStyle: 'italic' }}
            >
              F₁
            </text>
            <text
              y="66"
              x={focus}
              textAnchor="middle"
              fill="#222735"
              style={{
                fontFamily: 'Georgia',
                fontSize: 34,
                fontStyle: 'italic',
                opacity: step(t, 0.75, 1.12),
              }}
            >
              F₂
            </text>
          </g>
        </g>
      </svg>
      <div
        style={{
          position: 'absolute',
          left: 115,
          top: 98,
          fontFamily: font,
          letterSpacing: -1.4,
          fontSize: 36,
          opacity: show,
        }}
      >
        The geometry of orbits
      </div>
      <div
        style={{
          position: 'absolute',
          right: 125,
          top: 95,
          fontFamily: 'Georgia',
          fontSize: 41,
          fontVariantNumeric: 'tabular-nums',
          opacity: show,
        }}
      >
        <i>e</i> = {e.toFixed(2)}
      </div>
    </AbsoluteFill>
  )
}
export function Night({ end = false }: { end?: boolean }) {
  const t = useTime()
  return (
    <AbsoluteFill
      style={{ background: 'black', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}
    >
      <Img
        src={staticFile('paper/sky.png')}
        style={{
          position: 'absolute',
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: end ? 0.59 : 0.96,
          scale: 1.055 + t * 0.004,
          translate: '0 ' + (13 - t * 6) + 'px',
        }}
      />
      {end ? (
        <Colophon />
      ) : (
        <div
          style={{
            position: 'absolute',
            top: 346,
            textAlign: 'center',
            opacity: 1 - step(t, 1.91, 2.29),
          }}
        >
          <Mark width={700} t={t + 0.08} duration={1.25} />
          <div
            style={{
              fontSize: 40,
              color: '#edeae6',
              fontFamily: font,
              letterSpacing: -1.2,
              marginTop: 48,
              opacity: step(t, 0.68, 1.14),
              translate: '0 ' + (18 - 18 * step(t, 0.68, 1.14)) + 'px',
            }}
          >
            A local-first LaTeX editor
          </div>
        </div>
      )}
    </AbsoluteFill>
  )
}
const planet = [
  '....hhh...',
  '..hhhhgr..',
  '.hhhhggrr.',
  '.hhgrrrrdd',
  'hgggrrdrrd',
  'hgrrrddd.d',
  '.rrrddd.d.',
  '..ddddd...',
]
const inks: Record<string, string> = { h: '#fff2d8', g: '#ffd99d', r: '#dc9eb4', d: '#946484' }
function Planet({ t }: { t: number }) {
  const p = 2 * Math.PI * ramp(t, 0, 1.47)
  const w = (1 - Math.cos(p)) / 2
  const ang = p - 0.6 * Math.sin(p)
  return (
    <svg
      width={116}
      height={116}
      viewBox="-23 -23 46 46"
      style={{ overflow: 'visible', marginRight: 8 }}
    >
      <g transform={'translate(0 ' + -w * 1.6 + ')'}>
        <g transform="rotate(-27.5)">
          {Array.from({ length: 36 }, (_, i) => (
            <rect
              key={i}
              x={Math.cos((i * Math.PI) / 18 + p) * (14 + 14 * w)}
              y={Math.sin((i * Math.PI) / 18 + p) * (4 + 2 * w)}
              width={1}
              height={1}
              fill={i % 3 ? inks.r : inks.g}
            />
          ))}
        </g>
        {planet.map((row, i) =>
          [...row].map((s, j) => {
            if (s === '.') return null
            const o = (i + j * 7) * 2.31,
              spread = w * (i + j > 10 ? 9 : 1)
            return (
              <rect
                key={i * 10 + j}
                x={-10 + j * 2 + spread * Math.cos(o + ang)}
                y={-8 + i * 2 + spread * Math.sin(o + ang)}
                width={2.06}
                height={2.06}
                fill={inks[s]}
              />
            )
          }),
        )}
        <g transform="rotate(-27.5)">
          {Array.from({ length: 18 }, (_, i) => (
            <rect
              key={i}
              x={Math.cos(i * 0.64 + ang) * (13 + 27 * w)}
              y={Math.sin(i * 0.64 + ang) * (3 + 6 * w)}
              width={2}
              height={2}
              fill={i % 3 ? inks.g : inks.r}
            />
          ))}
        </g>
      </g>
    </svg>
  )
}
function Colophon() {
  const t = useTime(),
    k = step(t, 0.23, 1.08),
    hover = step(t, 0.8, 1.03)
  return (
    <AbsoluteFill
      style={{
        fontFamily: font,
        color: '#f7f4ee',
        alignItems: 'center',
        justifyContent: 'center',
        paddingBottom: 77,
      }}
    >
      <Mark t={t + 0.38} width={550} duration={0.96} />
      <div style={{ fontSize: 49, marginTop: 42, marginBottom: 79, letterSpacing: -1.9 }}>
        leafset.pages.dev
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          height: 104,
          paddingLeft: 8,
          paddingRight: 48,
          borderRadius: 80,
          background: 'linear-gradient(118deg,#241c2b,#3a2735 52%,#211c2b)',
          fontSize: 37,
          letterSpacing: -1,
          fontWeight: 590,
          border: '2px solid #fff0dc44',
          color: '#fff1dd',
          boxShadow: '0 0 46px rgba(232,147,160,' + 0.12 * hover + ')',
          scale: 1 + hover * 0.025,
        }}
      >
        <Planet t={t - 0.82} />
        Support me
      </div>
      <div style={{ fontSize: 29, marginTop: 32, letterSpacing: -0.65, color: '#d6cbd1' }}>
        buymeacoffee.com/ryanlovescaffeine
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 24,
          fontSize: 31,
          marginTop: 74,
          letterSpacing: -0.6,
          color: '#f8f2e7',
        }}
      >
        github.com/aryan-astra/Leafset <span style={{ opacity: 0.4 }}>·</span> Settings → Feedback
      </div>
      <Mouse
        x={1418 - 312 * k}
        y={796 - 195 * k}
        t={t}
        clicks={[]}
        opacity={step(t, 0.21, 0.46) * (1 - step(t, 2.62, 3))}
      />
    </AbsoluteFill>
  )
}
