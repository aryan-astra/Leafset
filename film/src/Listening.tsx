import { AbsoluteFill, Html5Audio, Img, staticFile } from 'remotion'
import { Face, Captions, Mark, Mouse, font, step, useTime } from './Footage'
import { Panel, Plate, display, glide } from './Editorial'

function Logo({ w }: { w: number }) {
  return (
    <Img src={staticFile('sarvam/sarvam-wordmark-white.svg')} width={w} style={{ display: 'block' }} />
  )
}
function Selection() {
  const t = useTime()
  const x = glide(t, 1.53, 2.18)
  const y = glide(t, 2.19, 2.78)
  return (
    <div
      style={{
        position: 'absolute',
        left: 850,
        top: 352,
        color: '#fffaf2',
        font: '58px/1.42 ' + display,
        letterSpacing: '-.035em',
        width: 970,
      }}
    >
      {['The violin would not fit in the case', 'because it was too small.'].map((s, i) => (
        <div key={s} style={{ width: 'fit-content', position: 'relative' }}>
          <span
            style={{
              position: 'absolute',
              left: -5,
              top: 4,
              bottom: 3,
              width: (i ? y : x) * 101.4 + '%',
              background: '#8e4b30',
              borderRadius: 6,
            }}
          />
          <span style={{ position: 'relative' }}>{s}</span>
        </div>
      ))}
      <Mouse
        t={t}
        opacity={step(t, 0.9, 1.38) * (1 - step(t, 2.76, 3.17))}
        clicks={[1.53]}
        x={810 * x - 221 * y}
        y={50 + 82 * glide(t, 2.05, 2.68)}
      />
    </div>
  )
}
function Sampler() {
  const t = useTime()
  const p = glide(t, 3.94, 4.25)
  const file = t < 3.96 ? 'voice-hover' : 'read'
  const top = 284.4 - 55.6 * p
  const h = 331.2 + p * 111.2
  const u = t - 9.41
  return (
    <AbsoluteFill>
      <Plate
        folder="listen15"
        takes={[
          [0, file],
          [6.57, 'generate-hover'],
          [7.03, 'waiting'],
          [8.09, 'ready'],
          [8.77, 'ready-hover'],
          [9.41, 'tick-0'],
          [10.41, 'tick-1'],
          [11.41, 'tick-2'],
          [12.41, 'tick-3'],
          [13.41, 'tick-4'],
        ]}
        crop={[513.8, top + 0.8, 412.4, h - 1.6]}
        stage={[1310, 488, 773]}
        radius={30}
        pointer={[
          [3, 884, 396, 0],
          [3.69, 722, 364],
          [3.96, 722, 364],
          [4.46, 738, 397, 0],
          [5.48, 849, 508, 0],
          [6.65, 791, 634],
          [7.13, 791, 634],
          [7.69, 837, 616, 0],
          [8, 751, 604, 0],
          [8.86, 561, 634],
          [9.45, 561, 634],
          [9.91, 598, 656, 0],
        ]}
        clicks={[3.91, 7.03, 9.41]}
      >
        {u >= 0 && (
          <div
            style={{
              position: 'absolute',
              left: 654,
              top: 630,
              width: 167,
              height: 7,
              background: '#2d2d2d',
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: 1,
                top: 1,
                width: 163,
                borderRadius: 4,
                height: 4,
                background: '#999',
              }}
            >
              <div
                style={{
                  background: '#fff6ec',
                  borderRadius: 4,
                  height: 4,
                  width: Math.min(163, (u * 163) / 4.5),
                }}
              />
            </div>
          </div>
        )}
      </Plate>
    </AbsoluteFill>
  )
}
function Playback() {
  const t = useTime()
  const p = glide(t, 9.14, 9.63)
  const wordT = [9.59, 9.74, 10.23, 10.52, 10.72, 10.96, 11.18, 11.38, 12.28, 12.71, 12.87, 13.1, 13.32]
  return (
    <AbsoluteFill style={{ fontFamily: font }}>
      <div style={{ position: 'absolute', left: 159, top: 178 }}>
        <div style={{ display: 'flex', gap: 25, alignItems: 'center' }}>
          <Mark width={207} t={t + 0.32} duration={1.08} color="#fff8f0" />
          <span style={{ fontWeight: 250, fontSize: 43, color: '#b4a89e' }}>×</span>
          <Logo w={235} />
        </div>
        <div
          style={{
            fontFamily: display,
            color: '#fffaf3',
            fontSize: 104,
            letterSpacing: '-.063em',
            lineHeight: 1.04,
            marginTop: 118,
            opacity: 1 - glide(t, 9, 9.29),
          }}
        >
          Read aloud
        </div>
        <div
          style={{
            color: '#e9a272',
            fontSize: 34,
            letterSpacing: '-.028em',
            marginTop: 32,
            opacity: 1 - glide(t, 9, 9.29),
          }}
        >
          Bulbul v4 Flash
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 161,
          top: 326,
          color: '#fff5eb',
          fontFamily: display,
          fontSize: 58,
          letterSpacing: '-.034em',
          width: 669,
          lineHeight: 1.29,
          opacity: glide(t, 9.3, 9.61),
        }}
      >
        {'The violin would not fit in the case because it was too small.'.split(' ').map((w, i) => (
          <span key={i} style={{ opacity: 0.42 + 0.58 * glide(t, wordT[i] - 0.06, wordT[i] + 0.15) }}>
            {w}{' '}
          </span>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 161,
          top: 670,
          display: 'flex',
          gap: 7,
          height: 90,
          alignItems: 'center',
        }}
      >
        {Array.from({ length: 46 }, (_, i) => (
          <div
            key={i}
            style={{
              width: 4,
              height:
                5 +
                (8 + p * 52) *
                  Math.pow(Math.sin((i * Math.PI) / 46), 1.1) *
                  (0.25 + 0.75 * Math.pow(Math.sin(i * 0.34 - t * 3) * Math.cos(0.13 * i + t * 3.7), 2)),
              borderRadius: 8,
              background: '#ef9864',
            }}
          />
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 161,
          top: 805,
          fontSize: 24,
          color: '#b6afa8',
          letterSpacing: '-.015em',
        }}
      >
        Local app · Simulated playback
      </div>
    </AbsoluteFill>
  )
}
export function Listening() {
  const t = useTime()
  return (
    <AbsoluteFill
      style={{ background: 'radial-gradient(ellipse at 86% 117%,#322219 0%,#161413 44%,#101011 81%)' }}
    >
      <Face />
      <Html5Audio src={staticFile('cut/short.wav')} />
      <Panel at={-0.31} until={13.76} slow={0.37}>
        <Playback />
        <Panel at={-0.08} until={3.52} slow={0.37} move={16}>
          <Selection />
        </Panel>
        <Panel at={3.24} slow={0.43} move={18}>
          <Sampler />
        </Panel>
      </Panel>
      <Panel at={13.45} slow={0.38}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'column',
            gap: 58,
            paddingBottom: 28,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 49 }}>
            <Mark t={t - 13.13} width={400} duration={0.75} />
            <span style={{ font: '250 75px ' + font, color: '#a99c8f' }}>×</span>
            <Logo w={421} />
          </div>
          <span style={{ font: '400 41px ' + font, color: '#fff9f2', letterSpacing: '-.03em' }}>
            leafset.pages.dev
          </span>
        </div>
      </Panel>
      <Captions
        lines={[
          [0.18, 2.79, 'In Leafset, select a passage'],
          [2.81, 4.88, 'and choose Read aloud.'],
          [5, 6.66, 'With your Sarvam key,'],
          [6.69, 9.35, 'Bulbul gives your words a voice.'],
          [9.58, 11.97, 'The violin would not fit in the case'],
          [12.02, 13.71, 'because it was too small.'],
        ]}
      />
    </AbsoluteFill>
  )
}
