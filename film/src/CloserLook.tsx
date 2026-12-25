import { AbsoluteFill, Html5Audio, Img, Sequence, staticFile, Track } from 'remotion'
import { Face, Captions, font, useTime, ramp } from './Footage'
import { Plate, Printed, Note, Panel, Label, glide, paper, ink, red, display } from './Editorial'
import { Sentence, Signature } from './Violin'
import { Night } from './OrbitStory'

function Templates() {
  const t = useTime()
  return t < 4.22 ? (
    <Panel at={-0.14} slow={0.4} move={18}>
      <Label>Start a project</Label>
      <Plate
        folder="show60"
        takes={[[0, 'templates']]}
        crop={[0, 0, 1440, 470]}
        pointer={[
          [0, 425, 257, 0],
          [0.87, 596, 231],
          [1.42, 596, 231],
          [2.48, 826, 213],
          [2.97, 826, 213],
          [4, 1235, 39],
        ]}
        clicks={[4.15]}
      />
    </Panel>
  ) : (
    <>
      <Printed title="Start locally" detail="Keep your files in this browser. No account required." />
      <Panel at={4.1} move={12}>
        <Plate
          folder="show60"
          takes={[[0, 'import']]}
          crop={[514, 219, 412, 462]}
          stage={[1320, 493, 654]}
        />
      </Panel>
    </>
  )
}
function Reference() {
  const t = useTime()
  return (
    <>
      <Printed title="Attention Is All You Need" detail="Vaswani et al. (2017)" />
      {t < 2.86 ? (
        <Plate
          folder="citations120"
          crop={[466, 357, 508, 186]}
          stage={[1301, 493, 962]}
          takes={[
            [0, 'bib-references'],
            [0.9, 'bib-V'],
            [1.03, 'bib-Va'],
            [1.2, 'bib-Vas'],
            [1.35, 'bib-Vasw'],
            [1.57, 'bib-Vaswa'],
            [1.79, 'bib-Vaswan'],
            [2, 'bib-Vaswani'],
            [2.12, 'bib-match'],
          ]}
          pointer={[
            [0, 624, 435, 0],
            [1.85, 636, 439, 0],
            [2.64, 501, 489],
          ]}
          clicks={[2.78]}
        />
      ) : (
        <Panel at={2.78} move={8}>
          <Plate
            folder="citations120"
            takes={[[0, 'bib-inserted']]}
            crop={[203, 482, 598, 177]}
            stage={[1301, 493, 962]}
          />
        </Panel>
      )}
    </>
  )
}
function Build() {
  return (
    <Plate
      folder="attention"
      takes={[
        [0, 'before-build'],
        [1.09, 'before-build-hover'],
        [1.28, 'first-build'],
        [1.98, 'start', 0.18],
      ]}
      focus={[
        [0, 1070, 504, 2.01],
        [1.49, 1070, 504, 2.01],
        [2.75, 720, 450, 1],
      ]}
      pointer={[
        [0, 913, 581, 0],
        [0.36, 941, 581],
        [1.1, 1070, 558],
        [1.4, 1070, 558],
        [1.82, 1089, 581, 0],
      ]}
      clicks={[1.21]}
    />
  )
}
function Choice() {
  return (
    <>
      <Printed title="Choose a model" detail={<>Use your own API key or run Ollama locally.</>} />
      <Note>
        ChatGPT plans use the Windows companion.
        <br />
        Claude profile sign-in is invite-only.
      </Note>
      <Plate
        folder="attention"
        crop={[290, 521, 391, 379]}
        stage={[1334, 470, 748]}
        takes={[
          [0, 'start'],
          [0.72, 'chooser'],
          [1.31, 'models-hover', 0.12],
          [2.2, 'astra'],
          [3.04, 'efforts-hover', 0.12],
          [4, 'extra'],
          [4.58, 'active'],
        ]}
        pointer={[
          [0, 480, 800, 0],
          [0.58, 520, 860],
          [0.77, 520, 860],
          [1.29, 454, 703],
          [1.99, 454, 623],
          [2.28, 454, 623],
          [2.98, 454, 762],
          [3.83, 454, 717],
          [4.08, 454, 717],
          [4.54, 462, 765, 0],
        ]}
        clicks={[0.65, 2.13, 3.93]}
      />
      <span
        style={{
          position: 'absolute',
          top: 860,
          left: 960,
          width: 748,
          textAlign: 'center',
          fontSize: 24,
          color: '#6c6760',
        }}
      >
        Simulated ChatGPT session
      </span>
    </>
  )
}
// Actual advance widths for the prompt in the captured input.
const widths = [
  0, 8.97, 16.93, 24.89, 28.55, 32.8, 40.49, 48.06, 51.72, 59.02, 63.27, 67.53, 74.98, 82.66, 86.91,
  90.06, 97.86, 105.54, 109.19, 116.77, 124.73, 132.42, 139.72, 143.97, 147.12, 154.91, 162.6, 166.25,
  173.55, 181.23, 189.19, 192.85, 200.81, 208.39, 213.2, 216.35, 224.03, 231.61, 235.26, 245.2, 248.38,
  252.03, 260.77, 264.42, 271.72, 279.4, 287.36, 291.02, 299.99, 302.48,
]
function Prompt() {
  const t = useTime(),
    n = Math.floor(ramp(t, 0.57, 3.61) * (widths.length - 1)),
    right = 32 + widths[n]
  return (
    <>
      <div
        style={{
          position: 'absolute',
          inset: '206px 0 auto',
          font: 'normal 84px ' + display,
          letterSpacing: '-.045em',
          textAlign: 'center',
        }}
      >
        From words to weights
      </div>
      <Plate
        folder="attention"
        crop={[0, 752, 701, 148]}
        stage={[960, 570, 1536]}
        takes={[
          [0, 'ready'],
          [3.61, 'prompt'],
          [4.13, 'preview-hover'],
        ]}
        pointer={[
          [0, 429, 843, 0],
          [3.16, 494, 842, 0],
          [4.19, 638, 816],
        ]}
        clicks={[4.3]}
      >
        {t < 3.61 && (
          <>
            <Img
              src={staticFile('attention/prompt.png')}
              style={{
                position: 'absolute',
                width: 1440,
                height: 900,
                left: 0,
                top: 0,
                clipPath: 'inset(803px ' + (1440 - right) + 'px 73px 32px)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: right + 1,
                top: 807,
                height: 17,
                width: 1,
                background: 'white',
              }}
            />
          </>
        )}
      </Plate>
    </>
  )
}
function Context() {
  return (
    <>
      <Printed
        title="Review what you share"
        detail="Your selected context goes to the model provider."
      />
      <Plate
        folder="attention"
        crop={[459, 158, 522, 584]}
        stage={[1337, 493, 723]}
        takes={[[0, 'preview']]}
        pointer={[
          [0, 595, 432, 0],
          [1.65, 695, 540, 0],
          [2.8, 897, 707],
        ]}
        clicks={[2.9]}
      />
    </>
  )
}
function Check() {
  return (
    <Plate
      folder="attention"
      takes={[
        [0, 'thinking'],
        [1.12, 'checking'],
        [2.88, 'review', 0.16],
      ]}
      focus={[
        [0, 352, 681, 2.08],
        [1.14, 352, 681, 2.08],
        [2.26, 720, 450, 1],
        [3.22, 720, 450, 1],
        [5.14, 349, 556, 2.08],
      ]}
    />
  )
}
function Review() {
  const t = useTime()
  return (
    <>
      {t < 5.72 ? (
        <Plate
          folder="attention"
          takes={[
            [0, 'review'],
            [5.53, 'review-hover'],
          ]}
          focus={[
            [0, 349, 556, 2.08],
            [2.94, 349, 556, 2.08],
            [4.56, 349, 216.5, 2.08],
          ]}
          pointer={[
            [0, 275, 577, 0],
            [0.83, 130, 573],
            [1.34, 130, 573],
            [2.45, 370, 678],
            [3.06, 370, 678],
            [4.42, 536, 212],
            [5.35, 652, 115],
          ]}
          clicks={[5.61]}
        />
      ) : (
        <>
          <Printed
            title="Autopilot"
            detail="Apply checked changes automatically on supported connections."
          />
          <Panel at={5.57} move={14} slow={0.46}>
            <Plate
              folder="attention"
              crop={[754, 450, 632, 179]}
              stage={[1283, 493, 1006]}
              takes={[[0, 'accepted-clean']]}
            />
            <div
              style={{
                position: 'absolute',
                top: 558,
                left: 1060,
                width: 445,
                height: 2,
                background: red,
                transformOrigin: 'left',
                opacity: 0.73,
                scale: glide(t, 6.19, 7.36) + ' 1',
              }}
            />
          </Panel>
        </>
      )}
    </>
  )
}
function Sketch() {
  const t = useTime()
  return t < 5.41 ? (
    <>
      <Printed
        title="Whiteboard to LaTeX"
        detail="Start with an image. Check the generated code before inserting it."
      />
      <Plate
        folder="citations120"
        takes={[
          [0, 'sketch'],
          [3.19, 'sketch-hover'],
          [3.41, 'trace', 0.09],
        ]}
        crop={[515, 325, 410, 500]}
        stage={[1331, 492, 665]}
        focus={[
          [0, 720, 455, 1],
          [3.31, 720, 455, 1],
          [4.39, 720, 599, 1],
        ]}
        pointer={[
          [0, 675, 432, 0],
          [1.91, 747, 482, 0],
          [3.12, 732, 577],
          [3.42, 732, 577],
          [4.24, 724, 814],
          [4.95, 724, 814],
        ]}
        clicks={[3.34]}
      />
    </>
  ) : (
    <>
      <Printed title="Dictate a request" detail="Review the transcript before sending it." />
      <Plate
        folder="pluto60"
        takes={[
          [0, 'voice'],
          [7.16, 'recording', 0.09],
        ]}
        crop={[515, 285, 410, 330]}
        stage={[1335, 493, 790]}
        pointer={[
          [0, 590, 497, 0],
          [5.76, 590, 497, 0],
          [6.94, 720, 511],
          [7.3, 720, 511],
          [7.91, 738, 529, 0],
        ]}
        clicks={[7.1]}
      />
    </>
  )
}

function Revision() {
  const t = useTime()
  return (
    <>
      <Label>Editing the source</Label>
      <Plate
        folder="attention"
        stage={[960, 502, 1496]}
        crop={[0, 281, 699, 239]}
        takes={[
          [0, 'manual'],
          [2.67, 'selected'],
          [2.85, 'type-l'],
          [3, 'type-o'],
          [3.13, 'type-n'],
          [3.29, 'type-g'],
          [3.71, 'noun-selected'],
          [4.02, 'noun-edited'],
          [4.21, 'file-selected'],
          [4.54, 'changed'],
        ]}
        pointer={[
          [0, 351, 430, 0],
          [1, 322, 412],
          [2.47, 234, 369],
          [2.62, 234, 369],
          [2.88, 246, 380, 0],
        ]}
        clicks={[2.62]}
      />
      <div
        style={{
          position: 'absolute',
          top: 830,
          left: 0,
          width: '100%',
          textAlign: 'center',
          fontSize: 28,
          opacity: glide(t, 3.19, 3.64),
          color: '#625e56',
        }}
      >
        Update the explanation and diagram to match.
      </div>
    </>
  )
}
function Result() {
  const t = useTime()
  return t < 4.36 ? (
    <Plate
      folder="attention"
      takes={[
        [0, 'manual'],
        [1.1, 'auto-hover'],
        [1.28, 'changed'],
        [1.84, 'building'],
        [2.62, 'compiled', 0.17],
      ]}
      pointer={[
        [0, 863, 137, 0],
        [0.98, 825, 29],
        [1.32, 825, 29],
        [1.75, 874, 64, 0],
      ]}
      clicks={[1.21]}
      focus={[
        [0, 1069, 224, 2.01],
        [1.39, 1069, 224, 2.01],
        [3.65, 1070, 272, 2.01],
      ]}
    />
  ) : (
    <Plate
      folder="attention"
      takes={[
        [0, 'compiled'],
        [8.29, 'export-hover'],
        [8.55, 'exported'],
      ]}
      focus={[
        [0, 1070, 272, 2.01],
        [6.95, 1070, 272, 2.01],
        [8.28, 720, 450, 1],
      ]}
      pointer={[
        [0, 1170, 299, 0],
        [7.09, 1170, 299, 0],
        [8.27, 1409, 29],
        [8.65, 1409, 29],
        [9.13, 1378, 53, 0],
      ]}
      clicks={[8.48]}
    />
  )
}
function Names({ left, right }: { left: string; right: string }) {
  return (
    <>
      {[left, right].map((txt, i) => (
        <div
          key={txt}
          style={{
            position: 'absolute',
            top: 68,
            left: i ? 1090 : 130,
            width: 700,
            textAlign: 'center',
            font: 'normal 51px ' + display,
            letterSpacing: -2,
          }}
        >
          {txt}
        </div>
      ))}
    </>
  )
}
function Exchange() {
  const t = useTime()
  const connected = t >= 5.63,
    sent = t >= 1.39,
    reply = t >= 4.24
  return (
    <>
      <Names left="Mira" right="Theo" />
      <svg width={1920} height={1080}>
        {[false, true].map((back, i) => {
          const d = glide(t, i ? 4.22 : 1.79, i ? 4.96 : 2.98)
          return (
            <g key={i} opacity={1 - glide(t, 5.55, 6.01)}>
              <path
                d={back ? 'M1121 603 Q960 691 799 603' : 'M799 459 Q960 371 1121 459'}
                fill="none"
                stroke={red}
                strokeWidth={2.5}
                strokeDasharray="4 10"
                opacity={d * 0.63}
              />
              <circle
                cx={back ? 1121 - 322 * d : 799 + 322 * d}
                cy={(back ? 603 : 459) + (back ? 1 : -1) * 176 * d * (1 - d)}
                r={6}
                fill={red}
                opacity={d > 0 ? 1 : 0}
              />
            </g>
          )
        })}
      </svg>
      <Plate
        folder="coauthors"
        stage={[480, 532, 574]}
        crop={connected ? [514, 219, 412, 462] : sent ? [514, 170, 412, 560] : [514, 274, 412, 352]}
        takes={[
          [0, 'invite'],
          [1.39, 'invitation'],
          [2.3, 'invitation-copied'],
          [4.98, 'approve'],
          [5.63, 'connected'],
        ]}
        pointer={[
          [0, 620, 461, 0],
          [1.16, 720, 589],
          [1.33, 720, 589],
          [2.19, 720, 493],
          [2.46, 720, 493],
          [2.91, 764, 500, 0],
          [4.62, 691, 572, 0],
          [5.2, 720, 693],
          [5.48, 720, 693],
          [5.61, 720, 693, 0],
        ]}
        clicks={[1.32, 5.26]}
      />
      <Panel at={0.27} slow={0.51} move={14}>
        <Plate
          folder="coauthors"
          stage={[1440, 532, 574]}
          crop={connected ? [514, 219, 412, 462] : reply ? [514, 302, 412, 296] : [514, 226, 412, 447]}
          takes={[
            [0, 'join-blank'],
            [2.98, 'join'],
            [4.24, 'reply'],
            [4.67, 'reply-copied'],
            [5.63, 'connected-theo'],
          ]}
          pointer={[
            [0, 591, 538, 0],
            [2.58, 645, 538, 0],
            [3.48, 660, 571],
            [4.16, 720, 637],
            [4.62, 720, 528],
            [4.96, 734, 528, 0],
          ]}
          clicks={[4.17]}
        />
      </Panel>
    </>
  )
}
function Resolve() {
  const t = useTime()
  return (
    <>
      <Names left="Mira’s comment" right="Theo’s edit" />
      <Plate
        folder="coauthors"
        stage={[480, 532, 653]}
        crop={t < 5.18 ? [514, 221, 412, 458] : [514, 280, 412, 340]}
        takes={[
          [0, 'comment-posted'],
          [3.57, 'resolve-before'],
          [5.18, 'resolve-after'],
        ]}
        pointer={[
          [0, 674, 607, 0],
          [4.01, 683, 629, 0],
          [4.95, 863, 589],
          [5.14, 863, 589],
          [5.18, 863, 589, 0],
        ]}
        clicks={[5.12]}
      />
      <Plate
        folder="coauthors"
        stage={[1440, 532, 850]}
        crop={[2, 307, 523, 201]}
        takes={[
          [0, 'select'],
          [2.16, 'peer-edit-1'],
          [2.4, 'peer-edit-2'],
          [2.62, 'peer-edit-3'],
          [2.91, 'peer-edit-4'],
          [3.15, 'peer-edit'],
        ]}
        pointer={[
          [0, 175, 345, 0],
          [1.5, 112, 409],
          [1.76, 104, 418],
          [2.09, 104, 418, 0],
        ]}
        clicks={[1.76]}
      />
      <div
        style={{
          position: 'absolute',
          width: 795,
          left: 1042,
          top: 734,
          textAlign: 'center',
          font: 'normal 37px ' + display,
          opacity: glide(t, 3.3, 3.89),
        }}
      >
        Here, <i>it</i> most likely refers to the <i style={{ color: red }}>violin</i>.
      </div>
    </>
  )
}
function Sync() {
  const t = useTime()
  return t < 8.52 ? (
    <>
      <Printed
        title={t < 6.89 ? 'Sync across devices' : 'On another device'}
        detail={
          t < 6.89
            ? 'Pick projects to copy to your own storage. Sync runs while Leafset is open.'
            : 'Reconnect your storage. Your AI credentials stay on each device.'
        }
      />
      <Note>Simulated Google Drive account</Note>
      <Plate
        folder="coauthors"
        stage={[1351, 492, 582]}
        crop={
          t < 2.19
            ? [514, 228, 412, 444]
            : t >= 5.63 && t < 7.94
              ? [514, 154, 412, 593]
              : [514, 226, 412, 447]
        }
        takes={[
          [0, 'storage'],
          [2.19, 'drive'],
          [5.07, 'drive-minute'],
          [5.63, 'drive-selected'],
          [7.94, 'drive-synced'],
        ]}
        pointer={[
          [0, 680, 510, 0],
          [0.96, 686, 502],
          [1.97, 625, 403],
          [2.29, 625, 403],
          [4.75, 662, 436],
          [5.11, 662, 436],
          [5.56, 675, 502],
          [6.05, 739, 512],
          [7.65, 618, 574],
          [7.93, 618, 574],
          [8.26, 663, 550, 0],
        ]}
        clicks={[2.12, 5, 7.87]}
      />
    </>
  ) : (
    <>
      <Label>On another device</Label>
      <Plate
        folder="coauthors"
        takes={[[0, 'second-library']]}
        crop={[0, 0, 1440, 248]}
        stage={[960, 475, 1688]}
      />
      <div style={{ position: 'absolute', width: '100%', top: 735, fontSize: 32, textAlign: 'center' }}>
        A closer look at attention
      </div>
    </>
  )
}
function Resume() {
  const t = useTime()
  return t < 3.44 ? (
    <Plate
      folder="resume60"
      takes={[
        [0, 'wide-before'],
        [0.98, 'wide-cursor'],
        [1.16, 'wide-in'],
        [1.38, 'wide-py'],
        [1.62, 'wide-pyth'],
        [1.85, 'wide-typed'],
        [2.05, 'wide-edited'],
        [2.75, 'wide-hover'],
        [2.94, 'wide-building'],
        [3.27, 'wide-after'],
      ]}
      focus={[
        [0, 352, 343, 2.08],
        [1.91, 352, 343, 2.08],
        [2.77, 720, 450, 1],
      ]}
      pointer={[
        [0, 327, 382, 0],
        [0.86, 275, 349],
        [1.18, 275, 349, 0],
        [1.92, 325, 367, 0],
        [2.82, 749, 29],
        [3.05, 749, 29],
        [3.39, 771, 48, 0],
      ]}
      clicks={[2.87]}
    />
  ) : (
    <Plate folder="resume60" crop={[50, 112, 1340, 562]} takes={[[0, 'wide-pdf']]} />
  )
}
export function CloserLook() {
  return (
    <AbsoluteFill style={{ background: paper, color: ink, fontFamily: font }}>
      <Face />
      <Html5Audio src={staticFile('cut/feature.wav')} />
      <Track name="A closer look at attention">
        <Sequence name="One sentence" from={0} durationInFrames={621}>
          <Sentence />
        </Sequence>
        <Sequence name="Leafset" from={621} durationInFrames={339}>
          <Signature />
        </Sequence>
        <Sequence name="Start locally" from={960} durationInFrames={372}>
          <Templates />
        </Sequence>
        <Sequence name="Vaswani et al." from={1332} durationInFrames={288}>
          <Reference />
        </Sequence>
        <Sequence name="First build" from={1620} durationInFrames={222}>
          <Build />
        </Sequence>
        <Sequence name="Model and reasoning" from={1842} durationInFrames={297}>
          <Choice />
        </Sequence>
        <Sequence name="Add the equation" from={2139} durationInFrames={262}>
          <Prompt />
        </Sequence>
        <Sequence name="Check context" from={2401} durationInFrames={180}>
          <Context />
        </Sequence>
        <Sequence name="Check the edit" from={2581} durationInFrames={314}>
          <Check />
        </Sequence>
        <Sequence name="Accept a change" from={2895} durationInFrames={645}>
          <Review />
        </Sequence>
        <Sequence name="Sketch and voice" from={3540} durationInFrames={532}>
          <Sketch />
        </Sequence>
        <Sequence name="One word" from={4072} durationInFrames={310}>
          <Revision />
        </Sequence>
        <Sequence name="A new reading" from={4382} durationInFrames={562}>
          <Result />
        </Sequence>
        <Sequence name="Exchange codes" from={4944} durationInFrames={510}>
          <Exchange />
        </Sequence>
        <Sequence name="Write together" from={5454} durationInFrames={456}>
          <Resolve />
        </Sequence>
        <Sequence name="Cloud storage" from={5910} durationInFrames={630}>
          <Sync />
        </Sequence>
        <Sequence name="Edit a resume" from={6540} durationInFrames={300}>
          <Resume />
        </Sequence>
        <Sequence name="Try Leafset" from={6840} durationInFrames={360}>
          <Night end />
        </Sequence>
      </Track>
      <Captions
        lines={[
          [0.42, 2.92, 'The violin would not fit in the case'],
          [3.1, 4.75, 'because it was too small.'],
          [5.29, 7.49, 'What was too small?'],
          [8.25, 9.56, 'The case.'],
          [10.37, 11.92, 'This is Leafset.'],
          [12.14, 15.79, 'A place to write, typeset and share your work.'],
          [16.17, 19.1, 'Choose a paper or a resume template,'],
          [19.34, 22.18, 'or bring in a whole project as a ZIP file.'],
          [22.32, 23.97, 'We can look up a reference'],
          [24, 26.82, 'and insert the citation as we write.'],
          [27.06, 30.43, 'Then build the PDF, right on this device.'],
          [30.85, 32.39, 'Connect a model,'],
          [32.44, 35.5, 'or use one that runs on your computer.'],
          [35.86, 37.55, 'Let’s add the equation'],
          [37.7, 39.67, 'and define each symbol.'],
          [39.91, 42.38, 'Review exactly what you’d like to share.'],
          [43.25, 45.46, 'Leafset checks the proposed edit'],
          [45.5, 47.89, 'with a separate build before you accept it.'],
          [48.42, 51.18, 'In Manual mode, you pick each change.'],
          [51.55, 54.25, 'Assisted lets you review a whole set.'],
          [54.54, 56.26, 'On supported connections, Autopilot'],
          [56.29, 58.82, 'can apply edits that pass the checks.'],
          [59.17, 60.68, 'Have a sketch on a whiteboard?'],
          [61.05, 64.25, 'Trace the drawing and insert it into your paper.'],
          [64.52, 67.64, 'Or dictate a request on supported devices.'],
          [68.05, 70.47, 'Now, change just one word.'],
          [70.8, 72.82, 'From small to long.'],
          [73.17, 75.2, 'With automatic builds on,'],
          [75.24, 77.32, 'the preview follows as we write.'],
          [77.54, 82.16, 'This time, it’s the violin that’s too long.'],
          [82.56, 84.34, 'When you’re ready for a coauthor,'],
          [84.36, 87.18, 'exchange invitation and reply codes privately.'],
          [88.93, 92.87, 'Now you can edit together, in real time.'],
          [94.29, 95.77, 'We can resolve the comment,'],
          [95.8, 98.12, 'and each keep a local copy.'],
          [98.79, 100.37, 'To work on another device,'],
          [100.55, 103.06, 'connect your own Google Drive or Dropbox.'],
          [103.56, 105.2, 'Choose how often to sync.'],
          [105.58, 108.8, 'Then, on the other device, connect the same account.'],
          [109.25, 111.45, 'You can use the same editor'],
          [111.49, 113.59, 'to update your resume.'],
          [114.39, 116.1, 'Explore the code on GitHub,'],
          [116.26, 119.13, 'or support the project on Buy Me a Coffee.'],
        ]}
      />
    </AbsoluteFill>
  )
}
