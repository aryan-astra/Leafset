import { AbsoluteFill, Html5Audio, Img, staticFile, Sequence, Track } from 'remotion'
import { Captions, Face, Mark, font, step, useTime } from './Footage'
import { Plate, display, glide, ink, paper } from './Editorial'
import { Instrument } from './Violin'

const cream = '#fff9f1',
  copper = '#ffac78'
function Header() {
  const t = useTime()
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 157,
          top: 142,
          display: 'flex',
          gap: 23,
          alignItems: 'center',
        }}
      >
        <Mark t={t + 0.43} width={229} duration={1.02} color={cream} />
        <span style={{ fontSize: 45, fontWeight: 230, color: '#bfb1a6' }}>×</span>
        <Img src={staticFile('sarvam/sarvam-wordmark-white.svg')} width={265} />
      </div>
      <div
        style={{
          position: 'absolute',
          top: 839,
          left: 160,
          color: '#bbafa7',
          fontSize: 25,
          letterSpacing: '-.012em',
        }}
      >
        Local Leafset · Simulated demo
      </div>
      <div
        style={{
          position: 'absolute',
          top: 835,
          right: 158,
          color: cream,
          fontSize: 30,
          letterSpacing: '-.035em',
          opacity: glide(t, 4.5, 5.35),
        }}
      >
        leafset.pages.dev
      </div>
    </>
  )
}

function Connect() {
  const t = useTime()
  return (
    <AbsoluteFill style={{ opacity: 1 - glide(t, 4.35, 4.6) }}>
      <div
        style={{
          position: 'absolute',
          left: 153,
          top: 348,
          color: cream,
          font: 'normal 115px/.97 ' + display,
          letterSpacing: '-.058em',
        }}
      >
        Connect
        <br />
        <span style={{ fontStyle: 'italic' }}>Sarvam</span>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 161,
          top: 648,
          fontSize: 35,
          letterSpacing: '-.025em',
          color: copper,
        }}
      >
        Settings <span style={{ margin: '0 8px' }}>→</span> AI connections
      </div>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: step(t, -0.14, 0.53),
          translate: '0 ' + (1 - step(t, -0.14, 0.64)) * 20 + 'px',
        }}
      >
        <Plate
          folder="voice15"
          crop={[514, 240, 412, 420]}
          stage={[1355, 494, 730]}
          takes={[
            [0, 'sarvam'],
            [1.88, 'key-focus'],
            [2.53, 'key'],
            [3.71, 'checking'],
          ]}
          pointer={[
            [0, 773, 388, 0],
            [0.69, 754, 429],
            [1.74, 650, 568],
            [1.99, 650, 568],
            [2.33, 650, 569, 0],
            [2.77, 774, 560, 0],
            [3.55, 745, 623],
            [3.76, 745, 623],
            [4.01, 765, 633, 0],
          ]}
          clicks={[1.85, 3.65]}
        >
          <div
            style={{
              position: 'absolute',
              left: 531,
              top: 603,
              width: 378,
              height: 40,
              borderRadius: 9,
              background: '#eeede9',
              color: ink,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              opacity: glide(t, 3.85, 3.95),
              fontSize: 14,
              fontWeight: 560,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16">
              <path d="M2 8l4 4 8-8" stroke={ink} strokeWidth="1.6" fill="none" />
            </svg>
            Connected
          </div>
        </Plate>
      </div>
    </AbsoluteFill>
  )
}
const features = [
  ['Writing', 'Sarvam-105B', 0],
  ['Images & scans', 'Sarvam Vision', 1.7],
  ['Dictation', 'Saaras v4', 3.98],
  ['Translation', 'Sarvam Translate', 6.18],
  ['Read aloud', 'Bulbul v4 Flash', 7.82],
] as const
function Index() {
  const t = useTime()
  const i = features.reduce((n, [, , s], j) => (j === 0 ? n : n + glide(t, s - 0.04, s + 0.32)), 0)
  return (
    <div style={{ position: 'absolute', left: 161, top: 300, width: 650 }}>
      {features.map(([title, model], j) => {
        const a = 1 - Math.min(1, Math.abs(i - j))
        return (
          <div
            key={title}
            style={{
              display: 'flex',
              height: 96,
              borderBottom: j === 4 ? 'none' : '1px solid #fff2',
              alignItems: 'center',
              justifyContent: 'space-between',
              opacity: glide(t, -0.09 + 0.04 * j, 0.22 + 0.04 * j) * (0.66 + 0.34 * a),
              translate: '0 ' + (1 - step(t, -0.1, 0.43)) * 10 + 'px',
            }}
          >
            <span style={{ font: 'normal 43px ' + display, letterSpacing: '-.04em', color: cream }}>
              {title}
            </span>
            <span
              style={{ fontSize: 30, color: a > 0.36 ? copper : '#e8dfd6', letterSpacing: '-.022em' }}
            >
              {model}
            </span>
          </div>
        )
      })}
      <div
        style={{
          position: 'absolute',
          width: 10,
          height: 10,
          borderRadius: 8,
          left: -29,
          top: 44 + 96 * i,
          background: copper,
        }}
      />
    </div>
  )
}
function Wave({ phase }: { phase: number }) {
  const t = useTime()
  return (
    <div
      style={{
        position: 'absolute',
        top: 421,
        height: 78,
        left: 0,
        right: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        opacity: Math.min(1, phase * 3),
      }}
    >
      {Array.from({ length: 61 }, (_, k) => {
        const amp = Math.sin((Math.PI * k) / 60) ** 1.4
        const peak = Math.sin(k * 0.205 + t * 3.95) * Math.cos(k * 0.35 - t * 5)
        return (
          <div
            key={k}
            style={{
              width: 3.6,
              borderRadius: 5,
              background: '#b4522a',
              height: 4 + phase * amp * (8 + peak * peak * 65),
            }}
          />
        )
      })}
    </div>
  )
}
function Scan() {
  const t = useTime(),
    v = glide(t, 1.84, 3.27)
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity: glide(t, 1.6, 1.87) * (1 - glide(t, 3.57, 3.97)),
      }}
    >
      <svg width="817" height="548">
        <path
          d="M70 106V76H100 M717 76H747V106 M70 398V428H100 M717 428H747V398"
          stroke="#cf673d"
          strokeWidth="3.5"
          fill="none"
        />
        <rect x="72" width="673" y="82" height={341 * v} fill="#e88645" opacity=".08" />
        <path d={'M71 ' + (82 + 341 * v) + 'h676'} stroke="#cb5e31" strokeWidth="2" />
        <rect
          x="116"
          width="585"
          y="304"
          height="86"
          rx="6"
          stroke="#c36a40"
          fill="none"
          strokeWidth="2.6"
          opacity={glide(t, 3.08, 3.37)}
        />
      </svg>
    </div>
  )
}
function Manuscript() {
  const t = useTime()
  const fix = glide(t, 0.36, 0.8),
    settle = glide(t, 1.23, 1.59),
    dict = glide(t, 3.79, 4.11),
    tr = glide(t, 6.18, 6.65)
  const listen = glide(t, 7.78, 8.15)
  const pulse = dict * (1 - glide(t, 5.65, 6.03)) + listen * (1 - glide(t, 9.61, 10.28))
  const sentence = 'The violin was too long.'
  return (
    <div
      style={{
        position: 'absolute',
        width: 817,
        height: 548,
        background: paper,
        color: ink,
        borderRadius: 13,
        left: 948,
        top: 235,
        boxShadow: '0 32px 72px -20px #0007',
        overflow: 'hidden',
        opacity: glide(t, -0.02, 0.32),
        translate: '0 ' + (1 - step(t, 0, 0.45)) * 24 + 'px',
      }}
    >
      <svg style={{ position: 'absolute', top: -37 * tr }} width="817" height="317">
        <g transform="translate(412 187) scale(1.01) rotate(-9)">
          <Instrument />
        </g>
      </svg>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 310 - 32 * tr,
          font: 'normal ' + (54 - 17 * tr) + 'px/1.24 ' + display,
          textAlign: 'center',
          letterSpacing: '-.039em',
          color: tr > 0.5 ? '#78685e' : ink,
        }}
      >
        {t < 1.59 ? (
          <span>
            The violin was{' '}
            <span
              style={{
                display: 'inline-block',
                color: '#a74531',
                textDecoration: fix > 0.12 ? 'line-through' : 'none',
                maxWidth: 160 * (1 - settle),
                verticalAlign: 'bottom',
                overflow: 'hidden',
                whiteSpace: 'pre',
                opacity: 1 - settle,
              }}
            >
              very{' '}
            </span>
            <span
              style={{
                display: 'inline-block',
                color: fix > 0 && settle < 0.7 ? '#246346' : ink,
                maxWidth: 81 * fix,
                overflow: 'hidden',
                verticalAlign: 'bottom',
                whiteSpace: 'pre',
              }}
            >
              too{' '}
            </span>
            long.
          </span>
        ) : (
          sentence.split(' ').map((w, i) => (
            <span
              key={w}
              style={{ opacity: 1 - 0.84 * dict * (1 - glide(t, 4.23 + 0.29 * i, 4.43 + 0.29 * i)) }}
            >
              {w}{' '}
            </span>
          ))
        )}
      </div>
      <Scan />
      <div
        lang="hi"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 341,
          opacity: tr,
          translate: '0 ' + (1 - tr) * 15 + 'px',
          font: '500 54px/1.32 "Nirmala UI", Mangal, sans-serif',
          textAlign: 'center',
        }}
      >
        {['वायलिन', 'बहुत', 'लंबा', 'था।'].map((w, i) => (
          <span key={w} style={{ color: listen > 0.24 && t > 8 + 0.37 * i ? '#a7431f' : ink }}>
            {w}{' '}
          </span>
        ))}
      </div>
      <Wave phase={pulse} />
    </div>
  )
}
export function Connector() {
  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(ellipse at 86% 117%,#332318 0%,#161413 44%,#101011 81%)',
        fontFamily: font,
      }}
    >
      <Face />
      <Header />
      <Html5Audio src={staticFile('cut/connector.wav')} />
      <Track name="Connect Sarvam">
        <Sequence name="Add your API key" from={0} durationInFrames={276}>
          <Connect />
        </Sequence>
        <Sequence name="From a draft to speech" from={267} durationInFrames={633}>
          <Index />
          <Manuscript />
        </Sequence>
      </Track>
      <Captions
        lines={[
          [0.16, 2.77, 'You can now connect Sarvam to Leafset'],
          [2.78, 4.43, 'with your API key.'],
          [4.77, 6.04, 'Edit a draft,'],
          [6.12, 8.35, 'extract text from a scan,'],
          [8.46, 10.32, 'or dictate a note.'],
          [10.66, 12.22, 'Then translate it,'],
          [12.29, 14.44, 'and listen to it read aloud.'],
        ]}
      />
    </AbsoluteFill>
  )
}
