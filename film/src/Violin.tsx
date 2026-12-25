import { AbsoluteFill } from 'remotion'
import { display, glide, ink, paper, red } from './Editorial'
import { Mark, font, step, useTime } from './Footage'

// A paper cutaway. Half of the spruce body is reflected about the strings.
const bout =
  'M -132 0 C -137 -29 -119 -66 -79 -72 C -44 -77 -43 -53 -23 -66 C -35 -42 4 -28 27 -48 Q 32 -53 31 -59 C 48 -43 52 -63 85 -56 C 120 -48 124 -19 123 0'
const shell =
  'M-294 0 C-296-67 -253-99 -196-99 L-68-99 Q-4-98 85-77 L244-52 C308-38 306 37 244 52 L85 77 Q-4 98-68 99 L-196 99 C-253 99-296 67-294 0Z'
export function Instrument() {
  return (
    <g stroke="#492316" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id="maple" x2=".28" y2="1">
          <stop stopColor="#7b321d" />
          <stop offset=".22" stopColor="#b55227" />
          <stop offset=".57" stopColor="#e78e44" />
          <stop offset="1" stopColor="#b65026" />
        </linearGradient>
        <pattern id="grain" width="36" height="7" patternUnits="userSpaceOnUse">
          <path
            d="M0 2 Q17 0 36 2 M0 5 Q20 7 36 5"
            stroke="#6e2f1d"
            strokeWidth=".73"
            fill="none"
            opacity=".45"
          />
        </pattern>
      </defs>
      <g transform="translate(-90 0)">
        {[-1, 1].map((n) => (
          <g key={n} transform={'scale(1 ' + n + ')'}>
            <path d={bout} transform="translate(-.8 2)" fill="#632718" />
            <path d={bout} fill="url(#maple)" />
            <path d={bout} fill="url(#grain)" stroke="#884021" strokeWidth="1.6" />
            <path d={bout} transform="scale(.96 .94)" stroke="#502814" fill="none" strokeWidth=".97" />
            <path
              d="M-49-31 Q-31-19 -11-29 Q2-36 16-29 M-38-24 Q-25-18-2-30"
              fill="none"
              stroke="#321a12"
              strokeWidth="2.6"
            />
            <circle cx="-48" cy="-31" r="3.1" fill="#231919" />
            <circle cx="15" cy="-29" r="2.7" fill="#231919" />
          </g>
        ))}
        <path d="M-129 5Q-136-24-118-42 Q-100-58-96-37Q-92-14-104 1 Q-115 13-129 5" fill="#2c2421" />
        <path d="M116-10L263-8Q269-16 286-10Q302-8 298 4L269 8L128 10Z" fill="#b75627" />
        <path d="M16-14L237-7L237 7L16 14Z" fill="#252320" stroke="#191816" />
        <path d="M-133-3L-66-12Q-63 0-66 12L-133 3Z" fill="#29231f" />
        <path d="M-19 -16 L-20 16" strokeWidth="4" stroke="#f8d596" />
        {[240, 250, 261, 272].map((x, i) => (
          <g key={x} transform={'translate(' + x + ' 0) scale(1 ' + (i % 2 ? 1 : -1) + ')'}>
            <path d="M0-9V14" strokeWidth="3.3" />
            <ellipse cy="16" rx="4.5" ry="6" fill="#292321" />
          </g>
        ))}
        <circle cx="287" r="9" fill="#833c1e" />
        <path d="M290 1Q286 6 283 2Q278-5 288-6" fill="none" stroke="#f5ab5a" strokeWidth="1.2" />
        {[-3, -1, 1, 3].map((y) => (
          <path
            key={y}
            d={'M-70 ' + y * 2.55 + ' L-19 ' + y * 2.9 + ' L237 ' + y * 1.42}
            stroke="#fae0b9"
            strokeWidth=".84"
            fill="none"
          />
        ))}
      </g>
    </g>
  )
}
function Case() {
  return (
    <g>
      <defs>
        <pattern id="velvet" patternUnits="userSpaceOnUse" width="4" height="4">
          <path d="M-1 1 L1 -1 M0 4L4 0 M3 5L5 3" stroke="#e5ddc9" opacity=".14" strokeWidth=".85" />
        </pattern>
      </defs>
      <path d="M-99 94 Q-98 138-77 138 H-15 Q9 138 7 92" stroke="#503821" strokeWidth="12" fill="none" />
      <path d="M-99 94 Q-98 138-77 138 H-15 Q9 138 7 92" stroke="#976345" strokeWidth="5" fill="none" />
      <path d={shell} fill="#171b1f" transform="translate(0 7)" />
      <path d={shell} fill="#273035" stroke="#141517" strokeWidth="3" />
      <path d={shell} fill="url(#velvet)" />
      <path
        d={shell}
        transform="scale(.974 .938)"
        stroke="#ae8054"
        strokeWidth="1.8"
        strokeDasharray="5 3"
        fill="none"
      />
      {[-139, 46].map((x, i) => (
        <g
          key={x}
          transform={'translate(' + x + ' ' + (i ? 85 : 98) + ') rotate(' + (i ? -13 : 0) + ')'}
        >
          <rect x="-11" y="-8" width="22" height="18" rx="2" fill="#b38a50" stroke="#664827" />
          <rect x="-7" y="-6" width="14" height="12" rx="1.5" fill="#e3c285" />
          <circle r="2.4" fill="#765837" />
        </g>
      ))}
      <path d="M-94 -39 L-79 -39 L-72 -31 L-79 -23 L-94 -23 L-100 -31Z" fill="#bb9065" />
      <path d="M-94 -31H-78" strokeWidth="2" stroke="#6f4d35" />
    </g>
  )
}
export function Sentence() {
  const t = useTime(),
    q = step(t, 4.6, 5.57),
    answer = glide(t, 7.63, 8.64),
    draw = glide(t, 6.36, 8.53)
  return (
    <AbsoluteFill style={{ background: paper, color: ink }}>
      <div style={{ position: 'absolute', inset: 0, opacity: 1 - glide(t, 9.7, 10.35) }}>
        <svg width="1920" height="1080" viewBox="0 0 1920 1080">
          <g
            opacity={1 - answer * 0.33}
            transform={
              'translate(' +
              (577 + 23 * step(t, -0.5, 2)) +
              ' ' +
              (275 - 6 * step(t, 0, 5)) +
              ') rotate(-9) scale(1.32)'
            }
          >
            <Instrument />
          </g>
          <g
            opacity={step(t, 0.4, 2.7)}
            transform={
              'translate(' +
              (1363 - 40 * step(t, 0, 2.8)) +
              ' ' +
              (253 - 10 * answer) +
              ') rotate(7) scale(' +
              (1.07 + 0.065 * answer) +
              ')'
            }
          >
            <Case />
          </g>
          <path
            d="M855 680 C855 829 1482 837 1478 583"
            stroke={red}
            fill="none"
            strokeWidth="3"
            pathLength="1"
            strokeDasharray="1 1"
            strokeDashoffset={1 - draw}
          />
          <path
            d="M1463 599L1478 580L1493 599"
            fill="none"
            stroke={red}
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={step(t, 8.32, 8.57)}
          />
          <path
            d="M1398 569Q1485 560 1553 567"
            stroke={red}
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength="1"
            strokeDasharray="1 1"
            strokeDashoffset={1 - answer}
          />

          <g fontFamily={display} fontSize={86} letterSpacing="-3.6">
            <text x="963" textAnchor="middle" y="542" fill={ink} opacity={step(t, -0.41, 0.46)}>
              The violin would not fit in the{' '}
              <tspan fill={answer > 0.4 ? red : ink} fontStyle="italic">
                case
              </tspan>
            </text>
            <text x="960" textAnchor="middle" y="650" fill={ink} opacity={step(t, 2.28, 3.09)}>
              because{' '}
              <tspan fill={q > 0.35 ? red : ink} fontStyle="italic">
                it
              </tspan>{' '}
              was too small.
            </text>
          </g>
        </svg>
      </div>
    </AbsoluteFill>
  )
}
export function Signature() {
  const t = useTime()
  return (
    <AbsoluteFill
      style={{ background: paper, alignItems: 'center', justifyContent: 'center', paddingBottom: 43 }}
    >
      <Mark width={665} t={t + 0.19} duration={1.79} color={ink} />
      <div
        style={{
          fontFamily: font,
          marginTop: 54,
          fontSize: 40,
          letterSpacing: -1.2,
          color: '#4c4b47',
          opacity: step(t, 1.41, 2.26),
          translate: '0 ' + 13 * (1 - step(t, 1.41, 2.26)) + 'px',
        }}
      >
        A local-first LaTeX editor
      </div>
    </AbsoluteFill>
  )
}
