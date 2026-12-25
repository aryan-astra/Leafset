import { AbsoluteFill, Html5Audio, Img, Sequence, Track, staticFile } from 'remotion'
import { Captions, Face, Mark, font, ramp, step, useTime } from './Footage'
import { Plate, glide } from './Editorial'

// Pointer coordinates use CSS pixels on a 1440px-wide workspace, captured at device scale 2.
function Window(props: Omit<React.ComponentProps<typeof Plate>, 'folder' | 'crop' | 'stage'>) {
  return (
    <Plate folder="studio30" crop={[0, 0, 1440, 682]} stage={[960, 533, 1736]} radius={19} {...props} />
  )
}
function Masthead() {
  const t = useTime(),
    end = glide(t, 28.38, 29.02)
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 276 + 684 * end,
          top: 69 + 395 * end,
          display: 'flex',
          alignItems: 'center',
          gap: 17,
          transform: 'translate(-50%,-50%) scale(' + (1 + 1.44 * end) + ')',
        }}
      >
        <Mark t={t + 0.29} duration={0.95} width={145} color="#faf6ef" />
        <span style={{ fontSize: 30, lineHeight: 1, fontWeight: 240, color: '#bcafa6' }}>×</span>
        <Img src={staticFile('sarvam/sarvam-wordmark-white.svg')} width={166} />
      </div>
      <div
        style={{
          position: 'absolute',
          right: 94,
          top: 55,
          color: '#bdb7b0',
          fontSize: 24,
          letterSpacing: '-.014em',
          opacity: 1 - end,
        }}
      >
        Local Leafset · Simulated Sarvam responses
      </div>
      <div
        style={{
          position: 'absolute',
          inset: '584px 0 auto',
          textAlign: 'center',
          letterSpacing: '-.035em',
          fontSize: 44,
          color: '#fff8ef',
          opacity: glide(t, 28.7, 29.04),
        }}
      >
        leafset.pages.dev
      </div>
    </>
  )
}
function Open() {
  const t = useTime()
  return (
    <AbsoluteFill style={{ translate: '0 ' + (1 - step(t, -0.18, 0.84)) * 19 + 'px' }}>
      <Window
        takes={[[0, 'full']]}
        focus={[
          [0, 720, 341, 1],
          [2.75, 720, 341, 1.005],
        ]}
      />
    </AbsoluteFill>
  )
}
function Setup() {
  return (
    <Window
      takes={[
        [0, 'sarvam'],
        [0.53, 'key-focus'],
        [0.7, 'key'],
        [1.4, 'checking'],
        [1.62, 'linked'],
      ]}
      focus={[
        [0, 720, 450, 1.46],
        [1.21, 720, 450, 1.46],
        [1.69, 720, 450, 1.19],
      ]}
      pointer={[
        [0, 607, 509, 0],
        [0.49, 658, 569],
        [0.84, 661, 569],
        [1.26, 720, 623],
        [1.5, 720, 623],
        [1.79, 759, 635, 0],
        [2.25, 801, 602, 0],
        [2.85, 720, 675],
        [3.05, 720, 675],
        [3.26, 748, 693, 0],
      ]}
      clicks={[1.35, 2.95]}
    />
  )
}
function Dictate() {
  return (
    <Window
      takes={[
        [0, 'voice'],
        [0.79, 'recording'],
        [1.38, 'recording1'],
        [1.84, 'clip'],
        [2.35, 'transcript'],
      ]}
      focus={[
        [0, 720, 450, 1.72],
        [1.63, 720, 450, 1.72],
        [2.32, 720, 450, 1.28],
      ]}
      pointer={[
        [0, 629, 440, 0],
        [0.65, 720, 511],
        [1.78, 720, 511],
        [2.18, 720, 590],
        [2.36, 720, 590],
        [2.66, 742, 610, 0],
        [2.96, 781, 589, 0],
        [3.54, 720, 659],
      ]}
      clicks={[0.72, 2.2, 3.59]}
    />
  )
}
function Request() {
  return (
    <Window
      takes={[
        [0, 'draft'],
        [1, 'draft-hover'],
        [1.23, 'thinking'],
      ]}
      focus={[
        [0, 348, 733, 2.08],
        [1.71, 348, 733, 2.08],
      ]}
      pointer={[
        [0, 475, 807, 0],
        [0.34, 497, 810],
        [1.09, 662, 860],
        [1.24, 662, 860],
        [1.54, 644, 871, 0],
      ]}
      clicks={[1.18]}
    />
  )
}
function Review() {
  return (
    <Window
      takes={[
        [0, 'review'],
        [2.94, 'inline-hover'],
      ]}
      focus={[
        [0, 348, 350, 2.135],
        [3.2, 348, 350, 2.135],
      ]}
      pointer={[
        [0, 480, 388, 0],
        [0.68, 449, 387, 0],
        [1.4, 343, 401],
        [2.78, 85, 382],
        [3.27, 85, 382],
      ]}
      clicks={[3.18]}
    />
  )
}
function Print() {
  const t = useTime()
  return (
    <Window
      takes={[
        [0, 'full-final'],
        [1.47, 'final', 0.12],
      ]}
      focus={[
        [0, 720, 341, 1],
        [0.35, 720, 341, 1],
        [1.42, 1070, 253, 2.015],
        [2.85, 1070, 253, 2.015],
      ]}
    >
      <div
        style={{
          position: 'absolute',
          left: 794.2,
          top: 237,
          width: 195,
          height: 1.33,
          background: '#bf582f',
          scale: glide(t, 1.17, 1.94) + ' 1',
          transformOrigin: 'left center',
        }}
      />
    </Window>
  )
}
function Notes() {
  return (
    <Window
      takes={[
        [0, 'note'],
        [1.24, 'expanded'],
        [2.46, 'extracted'],
        [2.84, 'scroll', 0.095],
        [3.72, 'ocr-hover'],
      ]}
      focus={[
        [0, 720, 550, 1.79],
        [1.12, 720, 550, 1.79],
        [1.78, 720, 547, 1.38],
        [2.41, 720, 547, 1.38],
        [2.8, 720, 647, 1.38],
        [3.66, 720, 647, 1.38],
      ]}
      pointer={[
        [0, 601, 456, 0],
        [0.47, 612, 512],
        [1.13, 693, 611],
        [1.38, 693, 611],
        [2.24, 720, 716],
        [2.56, 720, 716],
        [2.86, 738, 759, 0],
        [3.15, 748, 776, 0],
        [3.77, 595, 845],
      ]}
      clicks={[1.19, 2.38, 3.86]}
    />
  )
}
function Translate() {
  return (
    <Window
      takes={[
        [0, 'translate'],
        [1.14, 'hindi'],
      ]}
      focus={[
        [0, 720, 450, 1.38],
        [0.78, 720, 450, 1.38],
        [1.18, 720, 450, 1.095],
        [2.56, 720, 450, 1.095],
      ]}
      pointer={[
        [0, 611, 522, 0],
        [0.95, 720, 633],
        [1.1, 720, 633],
        [1.27, 746, 599, 0],
        [1.95, 794, 384, 0],
        [2.44, 720, 240],
      ]}
      clicks={[1.04, 2.52]}
    />
  )
}
function Listen() {
  const t = useTime()
  const elapsed = t - 2.4
  return (
    <AbsoluteFill style={{ opacity: 1 - glide(t, 4.06, 4.54) }}>
      <Window
        takes={[
          [0, 'read'],
          [1.36, 'ready'],
          [2.4, 'playing0'],
          [3.4, 'playing1'],
          [4.4, 'playing2'],
        ]}
        focus={[
          [0, 720, 450, 1.39],
          [1.04, 720, 450, 1.405],
          [4.6, 720, 450, 1.405],
        ]}
        pointer={[
          [0, 720, 304, 0],
          [0.39, 667, 480, 0],
          [1.04, 720, 633],
          [1.36, 720, 633],
          [2.28, 558, 633],
          [2.48, 558, 633],
          [2.93, 539, 663, 0],
        ]}
        clicks={[1.13, 2.4]}
      >
        {elapsed >= 0 && (
          <div
            style={{
              position: 'absolute',
              left: 654,
              top: 630,
              width: 166,
              height: 7,
              background: '#383838',
              display: 'flex',
              alignItems: 'center',
              paddingLeft: 1,
            }}
          >
            <div style={{ width: 163, height: 4, background: '#b6b6b6', borderRadius: 5 }}>
              <div
                style={{
                  width: 163 * ramp(elapsed, 0, 2.55),
                  height: 4,
                  borderRadius: 5,
                  background: '#f5f5f5',
                }}
              />
            </div>
          </div>
        )}
      </Window>
    </AbsoluteFill>
  )
}
export function StudioDemo() {
  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(ellipse at 79% 126%, #3a281e 0%, #191614 40%,#100f0f 80%)',
        fontFamily: font,
      }}
    >
      <Face />
      <Html5Audio src={staticFile('cut/studio30.wav')} />
      <Track name="Inside Leafset">
        <Sequence name="Leafset workspace" from={0} durationInFrames={165}>
          <Open />
        </Sequence>
        <Sequence name="Connect Sarvam-105B" from={165} durationInFrames={198}>
          <Setup />
        </Sequence>
        <Sequence name="Dictate with Saaras" from={363} durationInFrames={222}>
          <Dictate />
        </Sequence>
        <Sequence name="Send the request" from={585} durationInFrames={99}>
          <Request />
        </Sequence>
        <Sequence name="Review the source" from={684} durationInFrames={195}>
          <Review />
        </Sequence>
        <Sequence name="See the compiled PDF" from={879} durationInFrames={171}>
          <Print />
        </Sequence>
        <Sequence name="Read a note with Sarvam Vision" from={1050} durationInFrames={240}>
          <Notes />
        </Sequence>
        <Sequence name="Translate to Hindi" from={1290} durationInFrames={156}>
          <Translate />
        </Sequence>
        <Sequence name="Listen with Bulbul" from={1446} durationInFrames={354}>
          <Listen />
        </Sequence>
      </Track>
      <Masthead />
      <Captions
        lines={[
          [0.13, 2.84, 'This is Leafset, a LaTeX editor.'],
          [3.02, 5.99, 'Connect Sarvam with your own API key.'],
          [6.28, 7.9, 'Dictate an edit.'],
          [8.2, 10.98, '“Rewrite the opening in the active voice.”'],
          [11.31, 14.06, 'Review Sarvam’s changes in the source.'],
          [14.22, 17.22, 'Keep the edit, and the PDF updates.'],
          [17.61, 19.58, 'Sarvam Vision can pull text'],
          [19.6, 21.48, 'from a photo of your notes.'],
          [21.68, 23.68, 'Translate it into Hindi.'],
          [23.78, 26.22, 'Or listen to the original.'],
          [26.6, 28.94, '“Sound travels in waves.”'],
        ]}
      />
    </AbsoluteFill>
  )
}
