import { memo, useId, type CSSProperties } from 'react'
import { useTheme } from './ThemePicker'
import { generator } from './galaxy'
import './hanami.css'

const ring = Array.from({ length: 5 }, (_, i) => i)
const styles = (delay: number) => ({ '--open': delay + 'ms' }) as CSSProperties

// Each branch shares its petal artwork. The flowers unfold separately around their own stems.
function Artwork({ id }: { id: string }) {
  const paint = (name: string) => 'url(#' + id + name + ')'
  const random = generator(32564)
  return (
    <defs>
      <linearGradient id={id + 'edge'} x1="0" y1="0" x2="0.92" y2="0.2">
        <stop stopColor="#ffeaf1" />
        <stop offset=".28" stopColor="#ffb6c9" />
        <stop offset=".84" stopColor="#af285b" />
        <stop offset="1" stopColor="#6d173d" />
      </linearGradient>
      <radialGradient id={id + 'blade'} cx=".43" cy=".38" r=".68">
        <stop stopColor="#fff9f7" />
        <stop offset=".5" stopColor="#ffdbe4" />
        <stop offset=".77" stopColor="#ffa5bc" />
        <stop offset="1" stopColor="#dc6689" />
      </radialGradient>
      <linearGradient id={id + 'base'} x1="0" y1="0" x2=".12" y2="1">
        <stop stopColor="#ffb6cb" stopOpacity=".05" />
        <stop offset=".56" stopColor="#ffcadb" stopOpacity="0" />
        <stop offset=".85" stopColor="#d94777" stopOpacity=".76" />
        <stop offset="1" stopColor="#940b44" />
      </linearGradient>
      <radialGradient id={id + 'pollen'} cx=".35" cy=".28">
        <stop stopColor="#fffee3" />
        <stop offset=".53" stopColor="#ffe7ab" />
        <stop offset="1" stopColor="#f4b766" />
      </radialGradient>
      <linearGradient id={id + 'bark'} x1="0" y1="1" x2=".8" y2=".1">
        <stop stopColor="#472436" />
        <stop offset=".52" stopColor="#915463" />
        <stop offset="1" stopColor="#d68891" />
      </linearGradient>
      <g id={id + 'leaf'}>
        <path fill="#8d6572" d="M0 0Q-14 -18 4 -47Q22 -14 0 0" />
        <path fill="#634755" d="M0 0Q7 -27 4 -47Q22 -14 0 0" />
        <path
          d="M0 0L4 -40M2 -14L-4 -26M2 -25L9 -32"
          fill="none"
          stroke="#e5989b"
          strokeWidth=".7"
          opacity=".65"
        />
      </g>
      <g id={id + 'bud'}>
        <path d="M0 0C-7 -3 -11 -16 -2 -22C7 -29 16 -8 0 0" fill={paint('edge')} />
        <path d="M-5 -8Q-5 -25 3 -21Q-3 -19 -5 -8" fill="#fff0e6" />
        <path d="M0 2Q-6 -2 -7 -10L0 -4L6 -11Q6 -2 0 2" fill="#804050" />
      </g>
      <path
        id={id + 'silhouette'}
        d="M0 2C-14 -6 -33 -12 -33 -31C-33 -44 -21 -54 -10 -55Q-4 -56 0 -50C4 -56 13 -57 21 -52C31 -44 35 -32 29 -21Q24 -10 0 2Z"
      />
      <g id={id + 'petal'}>
        <use href={'#' + id + 'silhouette'} fill={paint('blade')} />
        <use href={'#' + id + 'silhouette'} fill={paint('base')} />
        <path
          d="M-31 -23Q-38 -44 -15 -54Q-27 -49 -27 -35Q-30 -24 -18 -12Q-28 -17 -31 -23"
          fill="#fff"
          opacity=".41"
        />
        <path d="M6 -4Q28 -26 21 -52Q39 -33 26 -17Q23 -14 6 -4" fill="#cc4d7a" opacity=".19" />
        <path d="M-14 -53C-1 -46 -11 -22 -2 -8Q-7 -18 -5 -44Q-5 -55 -14 -53" fill="#fff" opacity=".52" />
        {Array.from({ length: 17 }, (_, i) => {
          const u = (i - 8) / 8,
            x = u * 29,
            y = -48 + 28 * u * u + random() * 6
          return (
            <path
              key={i}
              d={`M${u * 2} -2 Q${u * 19 + random() * 6 - 3} -14 ${x} ${y} Q${u * 17} -14 0 -1`}
              fill={i % 3 ? '#b91c54' : '#fff'}
              opacity={0.06 + random() * 0.12}
            />
          )
        })}
        <path d="M0 1L-13 -11L-7 -9L-9 -18L-2 -9L0 -14L4 -6L11 -12L6 -4Z" fill="#b42158" opacity=".48" />
        <path
          d="M-32 -27C-37 -41 -15 -65 0 -50Q10 -61 23 -50"
          stroke="#fff1ee"
          strokeWidth=".85"
          opacity=".84"
          fill="none"
        />
      </g>
      <g id={id + 'heart'}>
        <circle r="9" fill="#a51850" />
        {Array.from({ length: 24 }, (_, i) => {
          const a = i * 2.39996,
            r = 5 + random() * 12,
            x = Math.cos(a) * r,
            y = Math.sin(a) * r
          return (
            <g key={i}>
              <path
                d={`M0 0 Q${x * 0.7 + 1.4} ${y * 0.6} ${x} ${y}`}
                fill="none"
                stroke="#ffd1ad"
                strokeWidth=".53"
              />
              <circle cx={x} cy={y} r={0.85 + random() * 0.88} fill={paint('pollen')} />
            </g>
          )
        })}
        <circle r="3.7" fill={paint('pollen')} />
      </g>
    </defs>
  )
}

function Flower({
  id,
  x,
  y,
  scale,
  tilt,
  delay,
  double = false,
}: {
  id: string
  x: number
  y: number
  scale: number
  tilt: number
  delay: number
  double?: boolean
}) {
  const random = generator(Math.floor(x * 731 + y))
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale} ${scale * (0.77 + random() * 0.25)})`}
    >
      {Array.from({ length: double ? 2 : 1 }, (_, n) => (
        <g key={n} transform={n ? 'rotate(36) scale(.72)' : 'scale(1)'}>
          {ring.map((i) => (
            <g
              key={i}
              transform={`rotate(${i * 72 - 5 + random() * 10}) scale(${1 + random() * 0.13} ${0.9 + random() * 0.17})`}
            >
              <g className="openingPetal" style={styles(delay + n * 220 + i * 58)}>
                <use href={'#' + id + 'petal'} />
              </g>
            </g>
          ))}
        </g>
      ))}
      <g className="openingHeart" style={styles(delay + (double ? 595 : 420))}>
        <use href={'#' + id + 'heart'} />
      </g>
    </g>
  )
}
const flowers = [
  [47, 242, 1.12, 24],
  [116, 262, 0.67, -6],
  [170, 202, 0.53, 55],
  [119, 156, 1.09, -18],
  [75, 125, 0.49, 35],
  [220, 147, 0.86, 26],
  [277, 111, 0.58, -12],
  [335, 119, 0.46, 45],
  [262, 63, 0.46, 5],
  [368, 199, 0.6, -28],
  [202, 241, 0.46, 39],
  [311, 177, 0.41, 51],
]
const buds = [
  [56, 82, -16],
  [183, 96, 29],
  [212, 188, -16],
  [252, 22, -12],
  [383, 61, 28],
  [432, 161, 39],
  [365, 134, 58],
  [331, 223, -5],
  [257, 222, 68],
  [114, 77, 3],
]
const leaves = [
  [8, 276, 22],
  [27, 226, -35],
  [74, 180, -28],
  [86, 220, 56],
  [101, 229, -30],
  [166, 146, 17],
  [185, 172, 78],
  [236, 108, -24],
  [302, 136, 66],
  [366, 101, 36],
  [390, 193, 93],
  [301, 172, 134],
  [235, 161, 135],
  [271, 43, -14],
  [156, 251, 104],
]

const Spray = memo(function Spray({
  variant,
}: {
  variant: 'left' | 'right' | 'library' | 'rail' | 'policy' | 'dialog' | 'mark'
}) {
  const id = useId()
  const small = variant === 'dialog' || variant === 'mark'
  const flipped = variant === 'right'
  return (
    <svg
      aria-hidden="true"
      className={'spray spray-' + variant}
      viewBox={small ? '0 0 124 124' : '0 0 480 350'}
      fill="none"
    >
      <Artwork id={id} />
      {small ? (
        <Flower id={id} x={62} y={62} scale={1.04} tilt={-12} delay={42} />
      ) : (
        <>
          <g className="bough" stroke={`url(#${id}bark)`} strokeLinecap="round">
            <path
              d="M-14 320 Q32 263 82 242 Q139 217 154 189 T244 140 Q284 119 322 120 T391 52"
              strokeWidth="5"
            />
            <path
              d="M-14 308 Q44 237 85 231 T155 184 Q183 156 243 143M75 239 Q101 213 101 177 T114 77 M98 188 Q65 169 56 82 M237 145 Q283 104 255 25 M248 142 Q284 136 310 177 T398 185 L432 161"
              strokeWidth="3"
            />
            <path
              d="M135 210Q156 190 183 96M97 237Q142 259 202 241L257 222M170 180L212 188M254 57L275 36 M323 119L365 134M374 193L331 223 M-5 255 L59 229 M375 81L383 61"
              strokeWidth="1.7"
            />
          </g>
          {leaves.map(([x, y, r], i) => (
            <use
              key={i}
              href={'#' + id + 'leaf'}
              transform={`translate(${x} ${y}) rotate(${r}) scale(${0.54 + (i % 4) * 0.14})`}
            />
          ))}
          {buds.map(([x, y, r], i) => (
            <use
              key={i}
              href={'#' + id + 'bud'}
              transform={`translate(${x} ${y}) rotate(${r}) scale(${0.52 + (i % 5) * 0.12})`}
            />
          ))}
          {flowers.map(([x, y, s, r], i) => (
            <Flower
              key={i}
              id={id}
              x={x}
              y={y}
              scale={s * (flipped ? 0.84 : 1)}
              tilt={r + (flipped ? 46 : 0)}
              delay={Math.round((flipped ? 190 : 0) + x * 1.85)}
              double={i === 3 || i === 7}
            />
          ))}
        </>
      )}
    </svg>
  )
})
export function Hanami({
  place,
}: {
  place: 'welcome' | 'library' | 'rail' | 'policy' | 'dialog' | 'mark'
}) {
  const theme = useTheme()
  if (theme !== 'hanami') return null
  if (place !== 'welcome') return <Spray variant={place} />
  return (
    <div className="blossomSky" aria-hidden="true">
      <Spray variant="left" />
      <Spray variant="right" />
      {Array.from({ length: 14 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 100) + '%',
            top: ((i * 61) % 94) + '%',
            animationDelay: -(i * 2.63) + 's',
            animationDuration: 9 + (i % 6) * 1.3 + 's',
            opacity: i % 3 === 0 ? 0.72 : 0.44,
          }}
        />
      ))}
    </div>
  )
}
