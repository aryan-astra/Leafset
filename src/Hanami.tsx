import { memo, useId, useEffect, useRef, type CSSProperties } from 'react'
import { useTheme } from './theme'
import { generator } from './galaxy'
import './hanami.css'

const ring = Array.from({ length: 5 }, (_, i) => i)
const styles = (delay: number) => ({ '--open': delay + 'ms' }) as CSSProperties

// Each branch shares its petal artwork. The flowers unfold separately around their own stems.
function Artwork({ id }: { id: string }) {
  return (
    <defs>
      <g id={id + 'leaf'}>
        <path fill="#818b76" d="M0 0L-8 -12L-7 -28L4 -46L11 -29L9 -14Z" />
        <path fill="#526052" d="M0 0L4 -46L11 -29L9 -14Z" />
      </g>
      <g id={id + 'bud'}>
        <path fill="#f2cfcb" d="M0 0L-7 -10L-5 -18L1 -23L8 -15L7 -7Z" />
        <path fill="#ce848d" d="M0 0L1 -23L8 -15L7 -7Z" />
        <path fill="#88846b" d="M0 2L-7 -9L0 -5L7 -10Z" />
      </g>
      <g id={id + 'petal'}>
        {/* Two paper faces share a fold from the tip notch to the stem. */}
        <path
          fill="currentColor"
          d="M0 2L-20 -14Q-32 -25 -28 -38L-23 -48Q-18 -55 -7 -55L0 -47L6 -55Q19 -54 25 -43L29 -33Q28 -20 18 -13Z"
        />
        <path fill="#ad4256" opacity=".21" d="M0 2V-47L6 -55Q19 -54 25 -43L29 -33Q28 -20 18 -13Z" />
        <path fill="#fff7ec" opacity=".44" d="M0 2L-20 -14Q-32 -25 -28 -38L-22 -27Z" />
        <path fill="#b36369" opacity=".21" d="M0 2L25 -43L29 -33Q28 -20 18 -13Z" />
        <path fill="#ce7a82" d="M0 2L-13 -16L-4 -10L0 -27L3 -11L13 -16Z" />
        <path fill="#994454" d="M0 2V-19L4 -9L9 -11Z" />
      </g>
      <g id={id + 'heart'}>
        <circle r="8.4" fill="#883948" />
        {Array.from({ length: 10 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 36 + 9})`}>
            <path stroke="#ecc580" strokeWidth="1.3" d="M0 -4V-13" />
            <circle cy={i % 2 ? -13 : -15} r="2" fill="#ffedbf" />
          </g>
        ))}
        <path fill="#f5c572" d="M0 -5L5 -2L3 4H-3L-5 -2Z" />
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
    <g className="corolla" data-x={x} data-y={y} style={{ transformOrigin: x + 'px ' + y + 'px' }}>
      <g
        style={{ '--cycle': 2400 + ((x * 73 + y * 11 + tilt * 83) % 9000) + 'ms' } as CSSProperties}
        transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale} ${scale * (0.77 + random() * 0.25)})`}
      >
        {Array.from({ length: double ? 2 : 1 }, (_, n) => (
          <g
            key={n}
            color={n ? '#ffede1' : ['#f6d6ce', '#f6e1d9', '#eeb8bf'][Math.floor(x + y) % 3]}
            transform={n ? 'rotate(36) scale(.66)' : 'scale(1)'}
          >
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

// Use the SVG's coordinates so mirrored branches, the tiny sample and the editor
// respond consistently. One geometry read per branch, no React renders on motion.
function usePetalMotion() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current!
    const motion = matchMedia('(prefers-reduced-motion: no-preference)')
    const blooms = Array.from(svg.querySelectorAll<SVGGElement>('.corolla'), (el) => ({
      el,
      x: Number(el.dataset.x),
      y: Number(el.dataset.y),
    }))
    let frame = 0
    let pointer: DOMPoint | undefined
    function reset() {
      cancelAnimationFrame(frame)
      frame = 0
      pointer = undefined
      for (const { el } of blooms) el.style.removeProperty('transform')
    }
    function update() {
      frame = 0
      const matrix = svg.getScreenCTM()
      if (!matrix || !pointer) return
      const local = pointer.matrixTransform(matrix.inverse())
      const radius = Math.min(166, 88 / Math.hypot(matrix.a, matrix.b))
      for (const { el, x, y } of blooms) {
        const dx = x - local.x,
          dy = y - local.y
        const distance = Math.hypot(dx, dy)
        if (distance >= radius || !Number.isFinite(distance)) {
          if (el.style.transform) el.style.removeProperty('transform')
          continue
        }
        const weight = (1 - distance / radius) ** 2
        const nudge = (weight * 16) / Math.max(distance, 12)
        const turn = weight * (x % 2 ? -12 : 12)
        el.style.transform = `translate(${dx * nudge}px, ${dy * nudge}px) rotate(${turn}deg) scale(${1 + weight * 0.14})`
      }
    }
    function move(e: PointerEvent) {
      if (e.pointerType === 'touch' || !motion.matches) return
      pointer = new DOMPoint(e.clientX, e.clientY)
      if (!frame) frame = requestAnimationFrame(update)
    }
    window.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerleave', reset)
    window.addEventListener('blur', reset)
    motion.addEventListener('change', reset)
    return () => {
      reset()
      window.removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', reset)
      window.removeEventListener('blur', reset)
      motion.removeEventListener('change', reset)
    }
  }, [])
  return ref
}

export const Spray = memo(function Spray({
  variant,
}: {
  variant: 'left' | 'right' | 'library' | 'rail' | 'policy' | 'dialog' | 'mark'
}) {
  const id = useId()
  const ref = usePetalMotion()
  const small = variant === 'dialog' || variant === 'mark'
  const flipped = variant === 'right'
  return (
    <svg
      aria-hidden="true"
      ref={ref}
      className={'spray spray-' + variant}
      viewBox={small ? '0 0 124 124' : '0 0 480 350'}
      preserveAspectRatio={variant === 'library' ? 'xMinYMax meet' : undefined}
      fill="none"
    >
      <Artwork id={id} />
      {small ? (
        <Flower id={id} x={62} y={62} scale={1.04} tilt={-12} delay={42} />
      ) : (
        <>
          <g className="bough" stroke="#906761" strokeLinecap="round">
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
      {Array.from({ length: 14 }, (_, i) => {
        const duration = 9 + (i % 6) * 1.3
        return (
          <i
            key={i}
            style={{
              left: ((i * 37) % 100) + '%',
              top: ((i * 61) % 94) + '%',
              animationDelay: -((i * 2.63) % duration) + 's',
              animationDuration: duration + 's',
              opacity: i % 3 === 0 ? 0.72 : 0.44,
            }}
          />
        )
      })}
    </div>
  )
}
