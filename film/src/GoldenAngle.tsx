import {
  AbsoluteFill,
  Easing,
  Img,
  Interactive,
  interpolate,
  Sequence,
  staticFile,
  Track,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import { Bloom } from './Bloom'
import { letters } from './Ink'
import { goldenAngle } from './Sunflower'

const paper = '#fff7d9'
const yellow = '#ffcd37'
const pine = '#073a2c'
const shade = 'radial-gradient(ellipse at 71% 43%, #1b6047 0%, #07392b 54%, #04261e 100%)'
const serif = '"Baskerville Old Face", Georgia, serif'
const ease = Easing.bezier(0.68, 0, 0.21, 1)
const out = Easing.bezier(0.18, 0.72, 0.12, 1)
const motion = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease } as const
const rise = { ...motion, easing: out }
const asset = (stem: string) => staticFile('sunflower/' + stem + '.png')

function Wordmark() {
  return (
    <svg width="100%" viewBox="713 329 798 196" fill="currentColor">
      {letters.map(([glyph, x], i) => (
        <path key={i} transform={'translate(' + x + ' 0)'} d={glyph.outline} />
      ))}
    </svg>
  )
}

function Question() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  return (
    <AbsoluteFill style={{ background: shade }}>
      <div
        style={{
          position: 'absolute',
          left: 820,
          top: -180,
          width: 1440,
          height: 1440,
          scale: interpolate(t, [0, 2.6, 4], [1.13, 0.99, 0.95], rise),
          translate: interpolate(t, [0, 2.6], ['24px 0px', '0px 0px'], rise),
        }}
      >
        <Bloom />
      </div>
      <div style={{ position: 'absolute', left: 124, top: 99, width: 236 }}>
        <Wordmark />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 115,
          top: 342,
          fontFamily: serif,
          lineHeight: 0.97,
          fontSize: 149,
          letterSpacing: -5,
        }}
      >
        <div style={{ overflow: 'hidden', paddingBottom: 26, marginBottom: -26 }}>
          <Interactive.Div
            name="Question"
            style={{ translate: interpolate(t, [-0.24, 0.7], ['0px 110px', '0px 0px'], rise) }}
          >
            How do you
          </Interactive.Div>
        </div>
        <div style={{ overflow: 'hidden', paddingBottom: 26, marginBottom: -26 }}>
          <Interactive.Div
            name="Typesetting"
            style={{ translate: interpolate(t, [0.05, 0.9], ['0px 178px', '0px 0px'], rise) }}
          >
            typeset a
          </Interactive.Div>
        </div>
        <Interactive.Div
          name="Subject"
          style={{
            fontFamily: 'Georgia',
            fontStyle: 'italic',
            fontSize: 148,
            letterSpacing: -9,
            color: yellow,
            opacity: interpolate(t, [0.41, 0.87], [0, 1], motion),
            translate: interpolate(t, [0.32, 1.38], ['0px 75px', '0px 0px'], rise),
          }}
        >
          sunflower?
        </Interactive.Div>
      </div>
    </AbsoluteFill>
  )
}

function Measure() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const progress = interpolate(t, [0.66, 2.8], [0, 1], motion)
  const rotation = progress * goldenAngle
  const key = [1.02, 1.21, 1.43, 1.68, 1.94, 2.35].filter((at) => t >= at).length - 1
  return (
    <AbsoluteFill style={{ background: yellow }}>
      <div style={{ position: 'absolute', left: 0, width: 1082, height: 1080, overflow: 'hidden' }}>
        <div
          style={{
            position: 'absolute',
            width: 1440,
            height: 920,
            transformOrigin: '0 0',
            transform:
              'translate(' + (104 - line.x * 3.25) + 'px,' + (399 - line.y * 3.25) + 'px) scale(3.25)',
          }}
        >
          <Img name="Equation in the editor" src={asset('edit')} style={{ width: 1440, height: 920 }} />
          {key >= 0 && (
            <Img
              name="Typed digits"
              src={asset('angle-' + key)}
              style={{
                position: 'absolute',
                left: line.x,
                top: line.y,
                width: line.width,
                height: line.height,
              }}
            />
          )}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 1082,
          width: 838,
          top: 114,
          color: pine,
          textAlign: 'center',
        }}
      >
        <Interactive.Div name="Angle" style={{ fontSize: 81, fontFamily: serif, letterSpacing: -3 }}>
          The golden angle
        </Interactive.Div>
        <svg
          viewBox="-360 -360 720 720"
          width="642"
          height="642"
          style={{ display: 'block', margin: '6px auto -22px' }}
        >
          <circle r="305" stroke={pine} opacity=".28" fill="none" strokeWidth="1.5" />
          {Array.from({ length: 120 }, (_, i) => (
            <path
              key={i}
              transform={'rotate(' + 3 * i + ')'}
              d={'M0 -305 V-' + (i % 5 === 0 ? 286 : 297)}
              stroke={pine}
              opacity=".68"
              strokeWidth={i % 5 === 0 ? 2 : 1.5}
            />
          ))}
          <path d="M0 -267 V0" stroke={pine} strokeWidth={3} />
          <circle
            r="258"
            fill="none"
            stroke={pine}
            strokeWidth="8"
            transform="rotate(-90)"
            strokeDasharray={258 * rotation + ' 2000'}
          />
          <g transform={'rotate(' + (rotation * 180) / Math.PI + ')'}>
            <path d="M0 -253 V0" stroke={pine} strokeWidth={4} />
            <circle cy="-258" r="15" fill={pine} />
          </g>
          <circle r="11" fill={pine} />
        </svg>
        <div
          style={{
            fontSize: 134,
            letterSpacing: -9,
            fontWeight: 550,
            lineHeight: 1,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {((rotation * 180) / Math.PI).toFixed(1)}°
        </div>
      </div>
    </AbsoluteFill>
  )
}

// Capture coordinates in the 1440 × 920 desktop viewport.
const line = { x: 238.8125, y: 288, width: 560.453125, height: 20 }
const button = { x: 846.171875, y: 25.875 }
const page = { x: 811.265625, y: 79.5, width: 620, height: 775 }
const fit = 1.02
const left = (1920 - 1440 * fit) / 2
const top = (1080 - 920 * fit) / 2
const mix = (a: number, b: number, k: number) => a + (b - a) * k

function Print() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const widen = interpolate(t, [2.55, 3.65], [0, 1], motion)
  const click = 2.11
  const reveal = interpolate(t, [4.86, 5.85], [0, 1], motion)
  const startScale = 3.55
  const scale = mix(startScale, fit, widen)
  const x = mix(1251 - button.x * startScale, left, widen)
  const cropX = mix(1082, left, widen)
  const cropY = mix(115, top, widen)
  const over = interpolate(t, [click, click + 0.41], [0, 1], rise)
  const pointer = interpolate(t, [0.85, 1.98], [0, 1], motion)
  return (
    <AbsoluteFill style={{ background: shade }}>
      <div style={{ position: 'absolute', left: 124, top: 257, opacity: 1 - widen }}>
        <Interactive.Div
          name="Build"
          style={{ fontFamily: serif, fontSize: 195, lineHeight: 1, letterSpacing: -7 }}
        >
          Build
        </Interactive.Div>
        <Interactive.Div
          name="Offline"
          style={{
            fontFamily: 'Georgia',
            fontStyle: 'italic',
            fontSize: 196,
            letterSpacing: -10,
            lineHeight: 1,
            color: yellow,
            translate: interpolate(t, [0, 0.72], ['0px 40px', '0px 0px'], rise),
          }}
        >
          offline.
        </Interactive.Div>
        <Interactive.Div
          name="Loading condition"
          style={{ fontSize: 48, letterSpacing: -1.6, marginTop: 54 }}
        >
          Once the compiler has loaded.
        </Interactive.Div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: cropX,
          top: cropY,
          width: mix(1340, 1440 * fit, widen),
          height: mix(923, 920 * fit, widen),
          borderRadius: 22,
          overflow: 'hidden',
          boxShadow: '0 30px 75px #00181266,0 0 0 2px #dfffde33',
        }}
      >
        <Img
          src={asset(t < 2.52 ? 'typed' : 'built')}
          name="Build in Leafset"
          style={{
            position: 'absolute',
            left: x - cropX,
            top: 0,
            width: 1440 * scale,
            height: 920 * scale,
          }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          left: mix(1640, 1265, pointer),
          top: mix(731, 115 + button.y * startScale, pointer),
          opacity: interpolate(t, [0.74, 1.08, 2.39, 2.56], [0, 1, 1, 0], motion),
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: -55,
            left: -55,
            width: 110,
            height: 110,
            borderRadius: '50%',
            border: '3px solid #ffcd37',
            scale: 0.1 + over,
            opacity: t < click ? 0 : 1 - over,
          }}
        />
        <svg
          width="61"
          height="76"
          viewBox="0 0 61 76"
          style={{
            filter: 'drop-shadow(0px 3px 5px #0005)',
            scale: interpolate(t, [1.99, 2.11, 2.22], [1, 0.84, 1], motion),
          }}
        >
          <path
            d="M4 4L53 39L32 41L44 64L32 70L20 47L4 60Z"
            fill="white"
            stroke="#102a20"
            strokeLinejoin="round"
            strokeWidth={4}
          />
        </svg>
      </div>
      {reveal > 0 && (
        <AbsoluteFill>
          <AbsoluteFill style={{ background: yellow, opacity: Math.min(1, reveal * 1.7) }} />
          <div
            style={{
              position: 'absolute',
              left: 145,
              top: 284,
              color: pine,
              opacity: interpolate(t, [5.37, 5.86], [0, 1], motion),
              translate: interpolate(t, [5.36, 6.25], ['0px 91px', '0px 0px'], rise),
            }}
          >
            <Interactive.Div
              name="Seed count"
              style={{ fontSize: 226, letterSpacing: -15, fontWeight: 530, lineHeight: 1 }}
            >
              610
            </Interactive.Div>
            <Interactive.Div
              name="Seeds"
              style={{
                fontSize: 163,
                fontFamily: 'Georgia',
                fontStyle: 'italic',
                letterSpacing: -9,
                lineHeight: 1.05,
              }}
            >
              seeds.
            </Interactive.Div>
            <Interactive.Div
              name="Page count"
              style={{ fontSize: 64, letterSpacing: -2.5, marginTop: 48 }}
            >
              One page.
            </Interactive.Div>
          </div>
          <div
            style={{
              position: 'absolute',
              left: mix(left + page.x * fit, 954, reveal),
              top: mix(top + page.y * fit, 78, reveal),
              width: page.width,
              height: page.height,
              overflow: 'hidden',
              transformOrigin: '0 0',
              scale: mix(fit, 921 / page.height, reveal),
              rotate: 1.7 * reveal + 'deg',
              boxShadow: '0 18px 36px #93530444',
            }}
          >
            <Img
              name="Compiled PDF"
              src={asset('built')}
              style={{ position: 'absolute', left: -page.x, top: -page.y, width: 1440, height: 920 }}
            />
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}

function Pocket() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  return (
    <AbsoluteFill style={{ background: yellow }}>
      <div style={{ position: 'absolute', left: 130, top: 329, color: pine, letterSpacing: -6 }}>
        <Interactive.Div name="LaTeX" style={{ fontSize: 155, lineHeight: 1, fontFamily: serif }}>
          LaTeX in
        </Interactive.Div>
        <Interactive.Div
          name="Pocket"
          style={{
            fontSize: 140,
            lineHeight: 1.03,
            fontFamily: 'Georgia',
            fontStyle: 'italic',
            letterSpacing: -9,
          }}
        >
          your pocket.
        </Interactive.Div>
      </div>
      <Img
        name="Narrow source view"
        src={asset('mobile-source')}
        style={{
          position: 'absolute',
          left: 898,
          top: 70,
          width: 390,
          height: 820,
          borderRadius: 30,
          boxShadow: '0 0 0 8px #191a16,0 36px 57px #74460377',
          translate: interpolate(t, [0, 0.91, 3], ['0px 1040px', '0px 20px', '0px 0px'], rise),
        }}
      />
      <Img
        name="Narrow PDF view"
        src={asset('mobile-pdf')}
        style={{
          position: 'absolute',
          left: 1362,
          top: 166,
          width: 390,
          height: 820,
          borderRadius: 30,
          boxShadow: '0 0 0 8px #191a16,0 36px 57px #74460377',
          translate: interpolate(t, [0.11, 1.02, 3], ['0px 1040px', '0px -16px', '0px 0px'], rise),
        }}
      />
    </AbsoluteFill>
  )
}

function Signature() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  return (
    <AbsoluteFill style={{ background: shade, alignItems: 'center', justifyContent: 'center' }}>
      <div
        style={{
          position: 'absolute',
          width: 1440,
          height: 1440,
          left: -1015,
          top: -806,
          scale: 0.92,
          rotate: '53deg',
        }}
      >
        <Bloom />
      </div>
      <div
        style={{
          position: 'absolute',
          width: 1440,
          height: 1440,
          right: -930,
          bottom: -869,
          scale: 0.94,
        }}
      >
        <Bloom />
      </div>
      <div style={{ width: 791, marginTop: -65, scale: interpolate(t, [0, 1], [0.89, 1], rise) }}>
        <Wordmark />
      </div>
      <Interactive.Div
        name="Closing line"
        style={{
          marginTop: 53,
          fontSize: 57,
          letterSpacing: -1.8,
          color: paper,
          opacity: interpolate(t, [0.18, 0.67], [0, 1], motion),
          translate: interpolate(t, [0.11, 0.9], ['0px 28px', '0px 0px'], rise),
        }}
      >
        Write and build LaTeX on your device.
      </Interactive.Div>
    </AbsoluteFill>
  )
}

export function GoldenAngle() {
  const { fps } = useVideoConfig()
  return (
    <AbsoluteFill style={{ background: pine, color: paper, fontFamily: 'LeafInter, Arial, sans-serif' }}>
      <style>
        {'@font-face{font-family:LeafInter;src:url("' +
          staticFile('sunflower/Inter.woff2') +
          '");font-weight:100 900}'}
      </style>
      <Track name="A sunflower on paper">
        <Sequence name="The question" from={0} durationInFrames={4 * fps}>
          <Question />
        </Sequence>
        <Sequence name="From code to angle" from={4 * fps} durationInFrames={4 * fps}>
          <Measure />
        </Sequence>
        <Sequence name="Build and inspect" from={8 * fps} durationInFrames={8 * fps}>
          <Print />
        </Sequence>
        <Sequence name="In your pocket" from={16 * fps} durationInFrames={3 * fps}>
          <Pocket />
        </Sequence>
        <Sequence name="Leafset" from={19 * fps} durationInFrames={3 * fps}>
          <Signature />
        </Sequence>
      </Track>
    </AbsoluteFill>
  )
}
