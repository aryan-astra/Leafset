import { AbsoluteFill, Html5Audio, Img, Sequence, staticFile, Track, useVideoConfig } from 'remotion'
import { Captions, Face, Footage, Mark, font, step, useTime } from './Footage'

function VoiceMark({ t }: { t: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, height: 60 }}>
      {[0.25, 0.53, 0.84, 1, 0.76, 0.4, 0.26].map((a, i) => (
        <div
          key={i}
          style={{
            width: 5,
            borderRadius: 8,
            background: '#ef9462',
            height: 7 + step(t, 0, 0.34) * a * (31 + 19 * Math.sin(t * 14 + i * 1.28)),
          }}
        />
      ))}
    </div>
  )
}
function Identity({ finish = false }: { finish?: boolean }) {
  const t = useTime()
  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#060709',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: font,
      }}
    >
      {finish ? (
        <div style={{ textAlign: 'center', color: '#faf8f3', transform: 'translateY(-40px)' }}>
          <Mark width={589} t={t + 0.16} duration={0.92} />
          <div
            style={{ fontSize: 42, letterSpacing: -1.6, marginTop: 44, opacity: step(t, 0.24, 0.65) }}
          >
            leafset.pages.dev
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            opacity: step(t, 0, 0.35),
            transform: 'translateY(' + (-37 - 9 * step(t, 0, 0.8)) + 'px)',
          }}
        >
          <VoiceMark t={t} />
          <div
            style={{
              fontSize: 37,
              color: '#c7c7c8',
              fontWeight: 430,
              letterSpacing: -0.8,
              marginTop: 24,
              marginBottom: 52,
            }}
          >
            Read aloud with
          </div>
          <Img src={staticFile('sarvam/sarvam-wordmark-white.svg')} width={674} />
        </div>
      )}
    </AbsoluteFill>
  )
}

function Setup() {
  return (
    <Footage
      shots={[
        [0, 'voice15/providers'],
        [0.32, 'voice15/providers-hover'],
        [0.8, 'voice15/sarvam'],
        [1.41, 'voice15/key-focus'],
        [1.65, 'voice15/key'],
        [2.63, 'voice15/checking'],
        [2.91, 'voice15/added'],
      ]}
      lens={[
        [0, 720, 390, 1.53],
        [0.76, 720, 390, 1.6],
        [1.31, 720, 469, 1.9],
        [2.58, 720, 471, 1.97],
        [3.05, 720, 469, 1.79],
        [3.79, 720, 468, 1.8],
      ]}
      cursor={[
        [0, 904, 346],
        [0.42, 796, 242],
        [0.85, 796, 242],
        [1.4, 660, 566],
        [1.85, 665, 566, 0],
        [2.1, 835, 579, 0],
        [2.55, 767, 623, 1],
        [2.7, 767, 623, 1],
        [3, 830, 684, 0],
      ]}
      hits={[0.8, 1.42, 2.63]}
      tag="Simulated connection"
    />
  )
}

function Read() {
  const t = useTime()
  return (
    <Footage
      shots={[
        [0, 'voice15/read'],
        [0.35, 'voice15/blank'],
        [1.51, 'voice15/typed'],
        [1.88, 'voice15/languages'],
        [2.18, 'voice15/english-hover'],
        [2.62, 'voice15/english'],
        [3.23, 'voice15/generate-hover'],
        [3.59, 'voice15/waiting'],
        [3.97, 'voice15/ready'],
        [4.27, 'voice15/ready-hover'],
        [4.5, 'voice15/playing-clean'],
        [5.43, 'voice15/playing-mid'],
      ]}
      lens={[
        [0, 720, 459, 1.83],
        [1.63, 720, 462, 1.94],
        [2.14, 720, 493, 1.74],
        [2.56, 720, 493, 1.74],
        [3.22, 720, 468, 1.89],
        [4.44, 720, 469, 1.97],
        [5.89, 720, 471, 2.01],
      ]}
      cursor={[
        [0, 850, 357, 0],
        [0.28, 583, 474, 1],
        [0.45, 583, 474, 0],
        [1.24, 834, 466, 0],
        [1.8, 884, 388, 1],
        [1.98, 884, 388],
        [2.31, 716, 438],
        [2.67, 716, 438],
        [3.25, 773, 634],
        [3.69, 773, 634],
        [4.32, 561, 633],
        [4.55, 561, 633],
        [4.92, 535, 698, 0],
      ]}
      hits={[0.29, 1.88, 2.62, 3.59, 4.5]}
      reveal={{
        file: 'voice15/typed',
        from: 0.36,
        to: 1.51,
        x: 545,
        y: 457,
        h: 22,
        w: 165.1,
        chars: 26,
        stops: [
          0, 7.35, 10.63, 18.68, 26.5, 30.93, 34.39, 42.43, 50.06, 57.88, 65.92, 72.92, 76.39, 80.81,
          88.64, 93.67, 101.27, 109.09, 117.15, 124.97, 128.43, 136.49, 139.77, 147.15, 154.15, 161.15,
          165.09,
        ],
      }}
      tag="Simulated playback"
    >
      {t >= 0.35 && t < 1.51 && (
        <div
          style={{
            position: 'absolute',
            left: 531,
            top: 562,
            width: 19,
            textAlign: 'right',
            background: '#1c1c1c',
            font: '500 13px/18px ' + font,
            color: '#aaa9ad',
          }}
        >
          {Math.floor((26 * (t - 0.35)) / 1.16)}
        </div>
      )}
      {t >= 4.5 && (
        <div
          style={{
            position: 'absolute',
            left: 655,
            top: 631,
            width: 163,
            height: 4,
            background: '#b5b5b5',
            borderRadius: 4,
          }}
        >
          <div style={{ height: 4, width: (t - 4.5) * 81.5, background: '#f5f5f5', borderRadius: 4 }} />
        </div>
      )}
    </Footage>
  )
}
function Sentence() {
  const t = useTime()
  return (
    <AbsoluteFill
      style={{
        background: '#060709',
        color: 'white',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: step(t, 0, 0.16),
      }}
    >
      <VoiceMark t={t} />
      <div
        style={{
          fontFamily: 'Georgia, serif',
          display: 'flex',
          gap: 24,
          fontSize: 112,
          marginTop: 40,
          letterSpacing: '-.05em',
          marginBottom: 100,
        }}
      >
        {['Light', 'bends', 'through', 'glass.'].map((word, i) => (
          <span
            key={word}
            style={{
              opacity: 0.27 + 0.73 * step(t, i * 0.27, i * 0.27 + 0.12),
              translate: '0 ' + (13 - 13 * step(t, i * 0.27, i * 0.27 + 0.22)) + 'px',
            }}
          >
            {word}
          </span>
        ))}
      </div>
      <div style={{ fontSize: 33, fontFamily: font, color: '#bcbcc2', position: 'absolute', top: 698 }}>
        Bulbul v4 Flash
      </div>
    </AbsoluteFill>
  )
}
export function Sarvam() {
  const { fps } = useVideoConfig()
  return (
    <AbsoluteFill style={{ backgroundColor: '#060709' }}>
      <Face />
      <Html5Audio src={staticFile('showmix/spot.wav')} name="Speech, keys and score" />
      <Track name="Sarvam AI">
        <Sequence name="Read aloud with Sarvam" durationInFrames={2.8 * fps}>
          <Identity />
        </Sequence>
        <Sequence name="Connect a key" from={2.8 * fps} durationInFrames={3.85 * fps}>
          <Setup />
        </Sequence>
        <Sequence name="A sentence in Bulbul" from={6.65 * fps} durationInFrames={5.9 * fps}>
          <Read />
        </Sequence>
        <Sequence name="Leafset" from={12.85 * fps}>
          <Identity finish />
        </Sequence>
      </Track>
      <Sequence from={11.4 * fps} durationInFrames={1.45 * fps} name="Read along">
        <Sentence />
      </Sequence>
      <Captions
        lines={[
          [0.13, 3.14, 'Sarvam AI is now in Leafset.'],
          [3.26, 5.55, 'Connect your own API key'],
          [5.55, 6.89, 'in the local app.'],
          [6.93, 8.2, 'Type a sentence,'],
          [8.24, 9.62, 'choose a language,'],
          [9.68, 12.48, 'and let Bulbul read it aloud.'],
          [12.65, 14.89, 'Try it in Leafset.'],
        ]}
      />
    </AbsoluteFill>
  )
}
