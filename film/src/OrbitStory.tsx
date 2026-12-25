import { AbsoluteFill, Img, staticFile } from 'remotion'
import { font, Mark, Mouse, step, ramp, useTime } from './Footage'

export function OrbitStory() {
  const t = useTime()
  // Edge-on, the tracks become two straight lines separated by the inclination.
  // As in OrbitNote, the inner paths are schematic.
  const edge = step(t, 2.61, 3.62)
  const pitch = 0.316 * (1 - edge)
  const inclination = (17.16 * Math.PI) / 180
  const slope = Math.tan(inclination) * Math.sqrt(1 - pitch * pitch)
  const a = 682,
    e = 0.249
  const b = a * Math.sqrt(1 - e * e)
  const x = (u: number) => a * (Math.cos(u) - e)
  const y = (u: number) => pitch * b * Math.sin(u) - slope * x(u)
  const phase = 0.6 - 0.56 * Math.min(t, 2.84) + 0.85 * step(t, 2.8, 4.86)
  const px = x(phase),
    py = y(phase)
  const reveal = step(t, 0.22, 1.16)
  const tag = step(t, 0.59, 1.22) * (1 - step(t, 2.34, 2.7))
  const earth = -2.66 - t * 0.46
  const ex = Math.cos(earth) * 153,
    ey = Math.sin(earth) * 153 * pitch
  const ink = '#182632',
    red = '#ac4229'
  const note = { fontFamily: '"Segoe Print", "Ink Free", Georgia, serif', fontSize: 39 }
  const center = 496
  const clip = 1 - step(t, 5.27, 5.55)
  return (
    <AbsoluteFill style={{ background: '#f9f7f0', color: ink, opacity: clip }}>
      <svg viewBox="0 0 1920 1080" style={{ fontFamily: font }} width="1920" height="1080">
        <g transform={'translate(1078 ' + center + ')'}>
          {[153, 330, 526].map((r, i) => (
            <ellipse
              key={r}
              rx={r}
              ry={Math.max(0.5, r * pitch)}
              stroke="#65717b"
              strokeWidth={2.25}
              fill="none"
              opacity={0.79 - edge * 0.46}
              strokeDasharray="1 1"
              pathLength={1}
              strokeDashoffset={0.12 * (1 - step(t, 0.0, 0.84 + i * 0.07))}
            />
          ))}
          <ellipse
            cx={-a * e}
            cy="0"
            rx={a}
            ry={Math.max(0.4, pitch * b)}
            transform={'matrix(1 ' + -slope + ' 0 1 0 0)'}
            fill="none"
            stroke={red}
            strokeWidth={3.4}
            opacity={0.18 + reveal * 0.82}
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={0.58 * (1 - reveal)}
          />
          <g opacity={edge}>
            <line x1="-820" x2="643" y1="0" y2="0" stroke={ink} strokeWidth="2" />
            <path d="M 252 0 A 252 252 0 0 0 241 -74" stroke={red} strokeWidth="3" fill="none" />
            <text x="282" y="-21" fontSize="47" fontFamily="Georgia" fontStyle="italic" fill={red}>
              17°
            </text>
            <text x="570" y="56" fontSize="30" fill={ink} textAnchor="end">
              Earth’s orbital plane
            </text>
            <text
              x="-777"
              y="193"
              fontFamily="Georgia"
              fontStyle="italic"
              fontSize="45"
              fill={red}
              transform="rotate(-17.16 -777 193)"
            >
              Pluto’s orbit
            </text>
          </g>
          <circle r="23" fill="#dc8831" />
          <circle r="29" stroke="#dc8831" strokeWidth="1.6" fill="none" />
          <circle cx={px} cy={py} r="17" stroke="#f9f7f0" strokeWidth="5" fill={red} />
          <g opacity={1 - step(t, 2.14, 2.56)}>
            <circle cx={ex} cy={ey} r="11" fill="#1b637c" stroke="#f9f7f0" strokeWidth="3" />
            <path
              d={'M -404 276 Q -262 283 ' + (ex - 14) + ' ' + (ey + 17)}
              fill="none"
              stroke="#1b637c"
              strokeWidth="2.2"
              strokeDasharray="5 6"
            />
            <text x="-420" y="290" textAnchor="end" style={note} fill="#1b637c">
              you are here
            </text>
          </g>
          <g opacity={tag}>
            <path
              d={'M 370 -296 Q 505 -313 ' + (px + 12) + ' ' + (py - 24)}
              fill="none"
              stroke={red}
              strokeWidth="2.55"
              strokeLinecap="round"
              pathLength="1"
              strokeDasharray="1 1"
              strokeDashoffset={1 - step(t, 0.73, 1.48)}
            />
            <text
              x="95"
              y="-326"
              style={{ ...note, fontSize: 41 }}
              fill={red}
              transform="rotate(-3 95 -326)"
            >
              pluto doesn’t give a f*ck.
            </text>
          </g>
          <text
            x={px + 26}
            y={py - 18}
            opacity={1 - step(t, 0.62, 1.05) + edge}
            fill={red}
            fontFamily="Georgia"
            fontSize="42"
            fontStyle="italic"
          >
            Pluto
          </text>
        </g>
        <text x="123" y="128" fontFamily="Georgia" fontSize="59" letterSpacing="-2.7" fill={ink}>
          {t < 2.94 ? 'The solar system' : 'A different plane'}
        </text>
        <text x="126" y="179" fontSize="24" fill="#586371" letterSpacing=".3">
          {t < 2.94 ? 'Schematic · not to scale' : 'Edge-on view'}
        </text>
        <g opacity={step(t, 3.48, 3.87)}>
          <text x="960" y="845" textAnchor="middle" fontSize="36" letterSpacing="-1" fill={ink}>
            One possible cause is Neptune’s outward migration.
          </text>
          <text x="960" y="897" textAnchor="middle" fontSize="26" fill="#55616e">
            R. Malhotra, The Origin of Pluto’s Orbit (1995)
          </text>
        </g>
      </svg>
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
