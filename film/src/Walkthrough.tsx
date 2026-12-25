import { AbsoluteFill, Html5Audio, Sequence, staticFile, Track } from 'remotion'
import { Captions, Face, Footage, font, step, useTime } from './Footage'
import { Night, OrbitStory } from './OrbitStory'

function Enter() {
  const t = useTime()
  return (
    <AbsoluteFill style={{ opacity: step(t, 0, 0.18) }}>
      <Footage
        shots={[[0, 'show60/welcome']]}
        lens={[
          [0, 720, 449, 1.33],
          [0.83333, 720, 458, 2.27],
        ]}
        cursor={[
          [0, 905, 672, 0],
          [0.31667, 854, 626, 1],
          [0.83333, 758, 582, 1],
          [0.98333, 758, 582, 1],
          [1.2, 758, 582, 0],
        ]}
        hits={[1]}
      />
    </AbsoluteFill>
  )
}
function Templates() {
  return (
    <Footage
      shots={[[0, 'show60/templates']]}
      lens={[
        [0, 720, 389, 1.31],
        [0.66667, 720, 383, 1.33],
        [1.35, 720, 376, 1.35],
      ]}
      cursor={[
        [0, 446, 286, 0],
        [0.38333, 599, 210],
        [0.68333, 599, 210],
        [1.25, 1253, 41],
        [1.4, 1253, 41],
      ]}
      hits={[1.35]}
    />
  )
}
function Import() {
  return (
    <Footage
      shots={[[0, 'show60/import']]}
      lens={[
        [0, 720, 475, 1.64],
        [1.16667, 720, 468, 1.81],
      ]}
      cursor={[
        [0, 1105, 252, 0],
        [0.48333, 786, 404, 1],
        [1.06667, 776, 398, 1],
        [1.31667, 776, 398, 0],
      ]}
      hits={[1.2]}
    />
  )
}
function Choice() {
  return (
    <Footage
      shots={[
        [0, 'show60/connections'],
        [0.36667, 'show60/providers'],
        [0.7, 'show60/gemini-hover'],
        [0.9, 'show60/gemini'],
        [1.46667, 'show60/gemini-key'],
      ]}
      lens={[
        [0, 720, 450, 2.25],
        [0.43333, 720, 367, 2.04],
        [0.81667, 720, 367, 2.04],
        [1.16667, 720, 469, 1.46],
        [1.85, 720, 471, 1.49],
      ]}
      cursor={[
        [0, 807, 465],
        [0.28333, 870, 511],
        [0.38333, 870, 511],
        [0.71667, 655, 299],
        [0.95, 655, 299],
        [1.26667, 638, 526],
        [1.38333, 638, 526],
        [1.61667, 716, 528, 0],
      ]}
      hits={[0.36667, 0.9, 1.35]}
    />
  )
}
function LocalModels() {
  return (
    <Footage
      shots={[
        [0, 'show60/providers'],
        [0.35, 'show60/providers-hover'],
        [1.08333, 'show60/ollama'],
      ]}
      lens={[
        [0, 720, 356, 2.15],
        [1, 720, 358, 2.19],
        [1.45, 720, 464, 2.37],
        [2.38333, 720, 467, 2.41],
      ]}
      cursor={[
        [0, 798, 274],
        [0.43333, 735, 388],
        [1.11667, 735, 388],
        [1.66667, 800, 523],
        [2.35, 799, 523, 0],
      ]}
      hits={[1.08333]}
    />
  )
}
function Plans() {
  return (
    <Footage
      shots={[
        [0, 'show60/welcome'],
        [2.72, 'show60/chatgpt', 0.13],
      ]}
      lens={[
        [0, 746, 452, 2.23],
        [1.67, 749, 452, 2.26],
        [2.42, 730, 466, 2.32],
        [3.1, 720, 468, 2.19],
        [5.09, 720, 459, 2.29],
      ]}
      cursor={[
        [0, 1050, 601, 0],
        [1.01, 1009, 571],
        [1.81, 1000, 575],
        [2.45, 791, 466],
        [2.78, 791, 466],
        [3.54, 829, 370],
        [4.22, 829, 370, 0],
      ]}
      hits={[2.72]}
    />
  )
}
function Pick() {
  return (
    <Footage
      source
      tag="Simulated ChatGPT session"
      shots={[
        [0, 'pluto60/start'],
        [0.39, 'pluto60/chooser'],
        [0.95, 'pluto60/models'],
        [1.29, 'pluto60/models-hover'],
        [1.98, 'pluto60/astra'],
        [2.57, 'pluto60/efforts'],
        [3.02, 'pluto60/efforts-hover'],
        [3.8, 'pluto60/extra'],
        [4.34, 'pluto60/active'],
      ]}
      lens={[
        [0, 352, 738, 2.1],
        [1.12, 352, 710, 2.36],
        [2.3, 352, 713, 2.41],
        [3.07, 352, 702, 2.4],
        [3.82, 352, 709, 2.36],
        [4.52, 352, 755, 2.38],
      ]}
      cursor={[
        [0, 597, 815],
        [0.32, 557, 859],
        [0.47, 557, 859],
        [0.84, 568, 705],
        [0.98, 568, 705],
        [1.35, 483, 624],
        [2.03, 483, 624],
        [2.43, 570, 763],
        [2.67, 570, 763],
        [3.08, 478, 718],
        [3.87, 478, 718],
        [4.27, 638, 686, 1],
        [4.48, 640, 692, 0],
      ]}
      hits={[0.39, 0.95, 1.98, 2.57, 3.8, 4.34]}
    />
  )
}
function Draft() {
  return (
    <Footage
      source
      tag="Simulated ChatGPT session"
      shots={[
        [0, 'pluto60/composer'],
        [0.27, 'pluto60/ready'],
        [2.1, 'pluto60/prompt'],
        [2.57, 'pluto60/thinking'],
      ]}
      lens={[
        [0, 352, 747, 2.37],
        [0.69, 352, 755, 2.4],
        [2, 352, 758, 2.43],
        [2.69, 352, 747, 2.32],
        [3.28, 352, 742, 2.36],
      ]}
      cursor={[
        [0, 140, 811, 0],
        [0.18, 107, 816, 1],
        [0.34, 107, 816, 0],
        [1.87, 396, 847, 0],
        [2.45, 661, 858, 1],
        [2.66, 661, 858, 1],
        [3.13, 637, 839, 0],
      ]}
      hits={[0.25, 2.57]}
      reveal={{
        file: 'pluto60/prompt',
        from: 0.29,
        to: 2.1,
        x: 31,
        y: 803,
        w: 392.21,
        h: 24,
        chars: 63,
        stops: [
          0, 7.81, 14.91, 22.87, 26.02, 33.32, 36.47, 44.15, 47.8, 55.49, 63.29, 73.69, 77.35, 84.93,
          92.35, 99.78, 107.36, 115.04, 119.29, 124.19, 127.46, 134.89, 138.04, 142.29, 149.85, 153.51,
          160.93, 168.62, 175.92, 183.6, 191.57, 199.15, 206.01, 209.67, 217.97, 221.12, 228.81, 233.06,
          240.73, 243.8, 249.67, 253.32, 261.28, 264.43, 271.29, 275.55, 282.91, 290.59, 298.02, 305.6,
          309.25, 314.06, 318.96, 326.54, 337.92, 341.58, 345.83, 353.52, 361.1, 364.76, 373.1, 380.78,
          388.46, 392.21,
        ],
      }}
    />
  )
}
function Changes() {
  return (
    <Footage
      tag="Simulated ChatGPT session"
      shots={[
        [0, 'pluto60/review'],
        [2.57, 'pluto60/review-hover'],
        [2.88, 'pluto60/accepted'],
      ]}
      lens={[
        [0, 671, 527, 1.36],
        [0.85, 348, 546, 2.81],
        [1.75, 348, 548, 2.84],
        [2.55, 538, 278, 1.76],
        [2.95, 538, 278, 1.76],
        [3.65, 750, 483, 1.37],
      ]}
      cursor={[
        [0, 489, 677, 0],
        [0.74, 368, 633],
        [1.21, 275, 633],
        [1.71, 275, 633],
        [2.57, 658, 114],
        [2.91, 658, 114],
        [3.36, 666, 180, 0],
      ]}
      hits={[2.88]}
    />
  )
}
function Modes() {
  return (
    <Footage
      source
      tag="Editing modes"
      shots={[
        [0, 'pluto60/active'],
        [0.32, 'pluto60/modes'],
        [0.98, 'pluto60/modes-hover'],
        [2.56, 'pluto60/modes-autopilot'],
      ]}
      lens={[
        [0, 352, 756, 2.22],
        [0.86, 352, 744, 2.42],
        [2.42, 352, 740, 2.45],
        [3.78, 352, 746, 2.48],
        [4.86, 352, 746, 2.48],
      ]}
      cursor={[
        [0, 214, 857],
        [0.23, 177, 860],
        [0.38, 177, 860],
        [0.62, 235, 707],
        [1.01, 285, 750],
        [2.17, 285, 749],
        [2.67, 283, 801],
        [4.58, 282, 801],
        [4.86, 290, 805, 0],
      ]}
      hits={[0.32]}
    />
  )
}
function Illustrations() {
  return (
    <Footage
      shots={[
        [0, 'pluto60/attached'],
        [0.36667, 'pluto60/image'],
      ]}
      lens={[
        [0, 404, 274, 2.39],
        [0.4, 404, 267, 2.41],
        [0.95, 404, 262, 2.42],
      ]}
      cursor={[
        [0, 184, 314],
        [0.26667, 109, 209],
        [0.41667, 109, 209],
        [0.8, 384, 203, 0],
      ]}
      hits={[0.36667]}
    />
  )
}
function Trace() {
  return (
    <Footage
      shots={[
        [0, 'pluto60/sketch'],
        [0.61667, 'pluto60/trace'],
      ]}
      lens={[
        [0, 720, 490, 1.82],
        [0.43333, 720, 506, 1.97],
        [0.91667, 720, 590, 1.71],
        [1.36667, 720, 601, 1.74],
      ]}
      cursor={[
        [0, 867, 375, 0],
        [0.46667, 732, 583],
        [0.66667, 732, 583],
        [1.01667, 765, 586, 0],
      ]}
      hits={[0.61667]}
    />
  )
}
function Dictate() {
  return (
    <Footage
      shots={[
        [0, 'pluto60/voice'],
        [0.2, 'pluto60/recording'],
        [0.71667, 'pluto60/recorded'],
        [1.03333, 'pluto60/transcript'],
      ]}
      lens={[
        [0, 720, 463, 2.27],
        [0.73333, 720, 468, 2.31],
        [1.06667, 720, 478, 1.76],
        [1.58333, 720, 483, 1.81],
      ]}
      cursor={[
        [0, 831, 470],
        [0.15, 769, 510],
        [0.73333, 769, 510],
        [0.96667, 780, 591],
        [1.05, 780, 591],
        [1.36667, 830, 614, 0],
      ]}
      tag="Dictation example"
      hits={[0.2, 0.71667, 1.03333]}
    />
  )
}
function Distance() {
  const t = useTime()
  return (
    <AbsoluteFill
      style={{
        background: '#f9f7f0',
        color: '#162f49',
        justifyContent: 'center',
        alignItems: 'center',
        fontFamily: font,
        paddingBottom: 64,
      }}
    >
      <div style={{ fontSize: 44, letterSpacing: -1.6, marginBottom: 55 }}>
        Pluto’s distance from the Sun
      </div>
      <svg width={1360} height={420} viewBox="0 0 1360 420">
        <g transform="translate(680 190)">
          {[-1, 1].map((sign, i) => (
            <g key={sign}>
              <path
                d={'M0 0 H' + (sign === -1 ? -348 : 578)}
                stroke="#203d53"
                strokeWidth="3"
                pathLength={1}
                strokeDasharray="1 1"
                strokeDashoffset={1 - step(t, -0.1, 0.37 + i * 0.1)}
              />
              <g
                transform={'translate(' + (sign === -1 ? -348 : 578) + ' 0)'}
                opacity={step(t, -0.08, 0.32 + i * 0.11)}
              >
                <circle r="14" fill="#ac4229" />
                <text y="-58" textAnchor="middle" fill="#162f49" fontSize="56" fontFamily="Georgia">
                  {i ? '49.3 AU' : '29.7 AU'}
                </text>
                <text
                  y="92"
                  textAnchor="middle"
                  fill="#162f49"
                  fontSize="46"
                  fontFamily="Georgia"
                  fontStyle="italic"
                >
                  {i ? 'a (1 + e)' : 'a (1 − e)'}
                </text>
              </g>
            </g>
          ))}
          <circle r="39" fill="#dc8831" />
          <text textAnchor="middle" fontFamily="Georgia" fontSize="42" y="96">
            Sun
          </text>
        </g>
      </svg>
      <div style={{ fontSize: 35, letterSpacing: -0.7 }}>a ≈ 39.5 AU &nbsp; · &nbsp; e ≈ 0.249</div>
    </AbsoluteFill>
  )
}
function Resume() {
  return (
    <Footage
      shots={[
        [0, 'resume60/wide-before'],
        [1.26, 'resume60/wide-cursor'],
        [1.48, 'resume60/wide-in'],
        [1.65, 'resume60/wide-py'],
        [1.81, 'resume60/wide-pyth'],
        [1.99, 'resume60/wide-typed'],
        [2.24, 'resume60/wide-edited'],
        [2.82, 'resume60/wide-hover'],
        [3.04, 'resume60/wide-building'],
        [3.36, 'resume60/wide-after'],
        [3.56, 'resume60/wide-pdf', 0.14],
      ]}
      lens={[
        [0, 720, 390, 1.34],
        [0.46, 720, 390, 1.34],
        [1.18, 348, 353, 2.82],
        [2.28, 348, 353, 2.88],
        [2.83, 720, 385, 1.35],
        [3.18, 720, 385, 1.35],
        [3.5, 720, 395, 1.36],
        [3.89, 720, 450, 1.46],
        [4.7, 720, 459, 1.48],
      ]}
      cursor={[
        [0, 492, 449, 0],
        [0.88, 341, 376, 1],
        [1.21, 275, 349, 1],
        [1.36, 275, 349, 0],
        [2.26, 338, 376, 0],
        [2.87, 749, 29, 1],
        [3.06, 749, 29, 1],
        [3.31, 786, 64, 0],
      ]}
      hits={[1.26, 3.04]}
    />
  )
}
function Publish() {
  return (
    <Footage
      shots={[
        [0, 'pluto60/accepted'],
        [0.5, 'pluto60/final'],
      ]}
      lens={[
        [0, 720, 384, 1.335],
        [0.38333, 720, 384, 1.335],
        [1.11667, 1070, 515, 2.72],
        [1.48333, 1070, 524, 2.75],
      ]}
      cursor={[
        [0, 827, 83, 0],
        [0.3, 738, 29, 1],
        [0.53333, 738, 29, 1],
        [0.76667, 755, 47, 0],
      ]}
      hits={[0.46667]}
    />
  )
}
function Share() {
  return (
    <Footage
      shots={[
        [0, 'pluto60/invite'],
        [0.7, 'pluto60/invite-hover'],
      ]}
      lens={[
        [0, 720, 469, 2.16],
        [1.38, 720, 471, 2.31],
      ]}
      cursor={[
        [0, 882, 458, 0],
        [0.68, 811, 589, 1],
        [1.28, 811, 589, 1],
      ]}
    />
  )
}
function Privacy() {
  return (
    <Footage
      shots={[
        [0, 'show60/storage'],
        [2.2, 'pluto60/preview'],
        [3.68, 'pluto60/preview-context'],
      ]}
      lens={[
        [0, 720, 464, 1.83],
        [1.98, 720, 469, 1.89],
        [2.2, 720, 469, 1.42],
        [3.36, 720, 469, 1.46],
        [4.09, 720, 469, 1.39],
        [5.13, 720, 469, 1.41],
      ]}
      cursor={[
        [0, 853, 421, 0],
        [2.7, 840, 476, 0],
        [3.46, 839, 604, 1],
        [3.72, 839, 604, 1],
        [4.52, 861, 628, 0],
      ]}
      hits={[3.68]}
    />
  )
}
function Feedback() {
  return (
    <Footage
      shots={[[0, 'show60/feedback']]}
      lens={[
        [0, 720, 466, 1.57],
        [1.56, 720, 466, 1.62],
      ]}
      cursor={[
        [0, 932, 576, 0],
        [0.56, 608, 434],
        [1.06, 608, 434],
        [1.58, 677, 444, 0],
      ]}
    />
  )
}
export function Walkthrough() {
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <Face />
      <Html5Audio src={staticFile('showmix/main.wav')} name="Narration, score and foley" />
      <Track name="Pluto on its own terms">
        <Sequence name="Pluto’s orbit" from={0} durationInFrames={333}>
          <OrbitStory />
        </Sequence>
        <Sequence name="Leafset" from={333} durationInFrames={90}>
          <Night />
        </Sequence>
        <Sequence name="Continue locally" from={423} durationInFrames={75}>
          <Enter />
        </Sequence>
        <Sequence name="Templates" from={498} durationInFrames={84}>
          <Templates />
        </Sequence>
        <Sequence name="Bring an existing project" from={582} durationInFrames={81}>
          <Import />
        </Sequence>
        <Sequence name="Your API key" from={663} durationInFrames={111}>
          <Choice />
        </Sequence>
        <Sequence name="Ollama" from={774} durationInFrames={147}>
          <LocalModels />
        </Sequence>
        <Sequence name="Connection requirements" from={921} durationInFrames={257}>
          <Plans />
        </Sequence>
        <Sequence name="A paper about Pluto" from={1178} durationInFrames={55}>
          <Footage
            shots={[[0, 'pluto60/start']]}
            lens={[
              [0, 720, 430, 1.34],
              [0.66, 720, 430, 1.36],
              [0.94, 592, 548, 1.63],
            ]}
            tag="Simulated ChatGPT session"
          />
        </Sequence>
        <Sequence name="Model and effort" from={1233} durationInFrames={273}>
          <Pick />
        </Sequence>
        <Sequence name="Prompt" from={1506} durationInFrames={195}>
          <Draft />
        </Sequence>
        <Sequence name="Review and keep" from={1701} durationInFrames={219}>
          <Changes />
        </Sequence>
        <Sequence name="Assisted and Autopilot" from={1920} durationInFrames={294}>
          <Modes />
        </Sequence>
        <Sequence name="Images" from={2214} durationInFrames={59}>
          <Illustrations />
        </Sequence>
        <Sequence name="Whiteboard" from={2273} durationInFrames={85}>
          <Trace />
        </Sequence>
        <Sequence name="Dictation" from={2358} durationInFrames={95}>
          <Dictate />
        </Sequence>
        <Sequence name="Check the math" from={2453} durationInFrames={73}>
          <Distance />
        </Sequence>
        <Sequence name="Build the PDF" from={2526} durationInFrames={84}>
          <Publish />
        </Sequence>
        <Sequence name="Collaboration" from={2610} durationInFrames={84}>
          <Share />
        </Sequence>
        <Sequence name="Engineering resume" from={2694} durationInFrames={285}>
          <Resume />
        </Sequence>
        <Sequence name="Storage and context" from={2979} durationInFrames={312}>
          <Privacy />
        </Sequence>
        <Sequence name="Send feedback" from={3291} durationInFrames={108}>
          <Feedback />
        </Sequence>
        <Sequence name="Support and source" from={3399} durationInFrames={201}>
          <Night end />
        </Sequence>
      </Track>
      <Captions
        lines={[
          [0.14, 2.91, 'Pluto never got the memo.'],
          [2.96, 5.53, 'Its orbit tilts seventeen degrees.'],
          [5.61, 8.15, 'Let’s explain why in Leafset.'],
          [8.27, 9.7, 'Open a template'],
          [9.7, 10.99, 'or import your own paper.'],
          [11.08, 12.8, 'Bring an API key,'],
          [12.84, 15.31, 'or run a local model with Ollama.'],
          [15.39, 17.52, 'Claude sign-in is invite-only.'],
          [17.59, 20.52, 'ChatGPT plans need the Windows companion.'],
          [20.62, 23.34, 'We’ll use GPT-6.3 Astra'],
          [23.34, 25.12, 'with extra high reasoning.'],
          [25.22, 27.39, 'Ask it to explain how eccentricity'],
          [27.39, 29.6, 'changes Pluto’s distance from the Sun.'],
          [29.69, 31.89, 'In Manual mode, review each edit.'],
          [32, 34.32, 'Assisted previews the whole change.'],
          [34.39, 36.87, 'Autopilot applies it after checks.'],
          [36.91, 37.91, 'Attach an image,'],
          [37.91, 39.34, 'trace a diagram,'],
          [39.34, 40.78, 'or dictate a question.'],
          [40.83, 42.96, 'Check the math, build your PDF,'],
          [43.01, 44.78, 'and invite a coauthor.'],
          [44.9, 47.32, 'Now put that project on your resume.'],
          [47.32, 49.5, 'Mention the tools you used.'],
          [49.63, 51.8, 'Files stay local by default.'],
          [51.85, 54.79, 'AI requests send context to your provider.'],
          [54.91, 57.06, 'Try Leafset, send feedback,'],
          [57.18, 59.69, 'and support the project if it helps.'],
        ]}
      />
    </AbsoluteFill>
  )
}
