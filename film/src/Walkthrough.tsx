import { AbsoluteFill, Html5Audio, Sequence, staticFile, Track } from 'remotion'
import { Captions, Face, Footage, step, useTime } from './Footage'
import { Night, OrbitStory } from './OrbitStory'

function Enter() {
  const t = useTime()
  return (
    <AbsoluteFill style={{ opacity: step(t, 0, 0.18) }}>
      <Footage
        shots={[[0, 'show60/welcome']]}
        lens={[
          [0, 720, 449, 1.33],
          [1.07, 720, 458, 2.27],
        ]}
        cursor={[
          [0, 905, 672, 0],
          [0.4, 854, 626, 1],
          [1.06, 758, 582, 1],
          [1.26, 758, 582, 1],
          [1.53, 758, 582, 0],
        ]}
        hits={[1.28]}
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
        [0.93, 720, 383, 1.33],
        [1.87, 720, 376, 1.35],
      ]}
      cursor={[
        [0, 446, 286, 0],
        [0.54, 599, 210],
        [0.96, 599, 210],
        [1.73, 1253, 41],
        [1.95, 1253, 41],
      ]}
      hits={[1.88]}
    />
  )
}
function Import() {
  return (
    <Footage
      shots={[[0, 'show60/import']]}
      lens={[
        [0, 720, 475, 1.64],
        [1.72, 720, 425, 1.91],
      ]}
      cursor={[
        [0, 1105, 252, 0],
        [0.71, 786, 404, 1],
        [1.57, 776, 398, 1],
        [1.96, 776, 398, 0],
      ]}
      hits={[1.79]}
    />
  )
}
function Choice() {
  return (
    <Footage
      shots={[
        [0, 'show60/connections'],
        [0.44, 'show60/providers'],
        [0.85, 'show60/gemini-hover'],
        [1.1, 'show60/gemini'],
        [1.79, 'show60/gemini-key'],
      ]}
      lens={[
        [0, 720, 450, 2.25],
        [0.52, 720, 367, 2.04],
        [0.99, 720, 367, 2.04],
        [1.41, 720, 469, 1.46],
        [2.26, 720, 471, 1.49],
      ]}
      cursor={[
        [0, 807, 465],
        [0.34, 870, 511],
        [0.47, 870, 511],
        [0.87, 655, 299],
        [1.15, 655, 299],
        [1.55, 638, 526],
        [1.68, 638, 526],
        [1.97, 716, 528, 0],
      ]}
      hits={[0.44, 1.1, 1.65]}
    />
  )
}
function LocalModels() {
  return (
    <Footage
      shots={[
        [0, 'show60/providers'],
        [0.4, 'show60/providers-hover'],
        [1.21, 'show60/ollama'],
      ]}
      lens={[
        [0, 720, 356, 2.15],
        [1.13, 720, 358, 2.19],
        [1.62, 720, 464, 2.37],
        [2.67, 720, 467, 2.41],
      ]}
      cursor={[
        [0, 798, 274],
        [0.49, 735, 388],
        [1.25, 735, 388],
        [1.87, 800, 523],
        [2.64, 799, 523, 0],
      ]}
      hits={[1.21]}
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
        [0, 'edit60/start'],
        [0.39, 'edit60/chooser'],
        [0.95, 'edit60/models'],
        [1.29, 'edit60/models-hover'],
        [1.98, 'edit60/astra'],
        [2.57, 'edit60/efforts'],
        [3.02, 'edit60/efforts-hover'],
        [3.8, 'edit60/extra'],
        [4.34, 'edit60/active'],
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
        [0, 'edit60/composer'],
        [0.27, 'edit60/ready'],
        [2.1, 'edit60/prompt'],
        [2.57, 'edit60/thinking'],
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
      reveal={{ file: 'edit60/prompt', from: 0.29, to: 2.1, x: 31, y: 803, w: 226, h: 24, chars: 37 }}
    />
  )
}
function Changes() {
  return (
    <Footage
      tag="Simulated ChatGPT session"
      shots={[
        [0, 'edit60/review'],
        [2.57, 'edit60/review-hover'],
        [2.88, 'edit60/accepted'],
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
        [1.21, 278, 653],
        [1.71, 278, 653],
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
        [0, 'edit60/active'],
        [0.32, 'edit60/modes'],
        [0.98, 'edit60/modes-hover'],
        [2.56, 'edit60/modes-autopilot'],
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
        [0, 'show60/attached'],
        [0.53, 'show60/image'],
      ]}
      lens={[
        [0, 404, 274, 2.39],
        [0.56, 404, 267, 2.41],
        [1.35, 404, 262, 2.42],
      ]}
      cursor={[
        [0, 184, 314],
        [0.38, 109, 209],
        [0.59, 109, 209],
        [1.13, 384, 203, 0],
      ]}
      hits={[0.53]}
    />
  )
}
function Trace() {
  return (
    <Footage
      shots={[
        [0, 'detail/sketch'],
        [1.09, 'detail/trace'],
      ]}
      lens={[
        [0, 720, 459, 1.39],
        [0.77, 720, 460, 1.42],
        [1.62, 720, 466, 1.29],
        [2.41, 720, 466, 1.31],
      ]}
      cursor={[
        [0, 867, 375, 0],
        [0.81, 735, 499],
        [1.17, 735, 499],
        [1.8, 765, 586, 0],
      ]}
      hits={[1.09]}
    />
  )
}
function Dictate() {
  return (
    <Footage
      shots={[
        [0, 'show60/voice'],
        [0.41, 'show60/recording'],
        [1.46, 'show60/recorded'],
        [2.08, 'show60/transcript'],
      ]}
      lens={[
        [0, 720, 463, 2.27],
        [1.48, 720, 468, 2.31],
        [2.14, 720, 478, 1.76],
        [3.2, 720, 483, 1.81],
      ]}
      cursor={[
        [0, 831, 470],
        [0.31, 769, 510],
        [1.49, 769, 510],
        [1.94, 780, 591],
        [2.11, 780, 591],
        [2.76, 830, 614, 0],
      ]}
      tag="Dictation example"
      hits={[0.41, 1.46, 2.08]}
    />
  )
}
function Cite() {
  return (
    <Footage
      shots={[
        [0, 'main/references'],
        [0.78, 'main/reference-match'],
      ]}
      lens={[
        [0, 720, 461, 2.28],
        [1.74, 720, 443, 2.42],
      ]}
    />
  )
}
function Publish() {
  return (
    <Footage
      shots={[
        [0, 'edit60/accepted'],
        [0.58, 'edit60/final'],
      ]}
      lens={[
        [0, 720, 384, 1.335],
        [0.46, 720, 384, 1.335],
        [1.31, 1070, 515, 2.72],
        [1.75, 1070, 524, 2.75],
      ]}
      cursor={[
        [0, 827, 83, 0],
        [0.36, 738, 29, 1],
        [0.62, 738, 29, 1],
        [0.9, 755, 47, 0],
      ]}
      hits={[0.55]}
    />
  )
}
function Share() {
  return (
    <Footage
      shots={[
        [0, 'peers/invite'],
        [1.17, 'peers/comment-posted'],
      ]}
      lens={[
        [0, 720, 469, 2.16],
        [1.1, 720, 470, 2.26],
        [1.4, 720, 465, 1.77],
        [2.47, 720, 514, 1.86],
      ]}
    />
  )
}
function Privacy() {
  return (
    <Footage
      shots={[
        [0, 'show60/storage'],
        [2.2, 'show60/preview'],
        [3.68, 'show60/preview-context'],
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
      <Track name="The geometry of orbits">
        <Sequence name="The shape of an orbit" from={0} durationInFrames={153}>
          <OrbitStory />
        </Sequence>
        <Sequence name="Leafset" from={153} durationInFrames={135}>
          <Night />
        </Sequence>
        <Sequence name="Continue locally" from={288} durationInFrames={96}>
          <Enter />
        </Sequence>
        <Sequence name="Templates" from={384} durationInFrames={117}>
          <Templates />
        </Sequence>
        <Sequence name="Bring an existing project" from={501} durationInFrames={120}>
          <Import />
        </Sequence>
        <Sequence name="Your API key" from={621} durationInFrames={135}>
          <Choice />
        </Sequence>
        <Sequence name="Ollama" from={756} durationInFrames={165}>
          <LocalModels />
        </Sequence>
        <Sequence name="Connection requirements" from={921} durationInFrames={257}>
          <Plans />
        </Sequence>
        <Sequence name="The geometry of orbits in Leafset" from={1178} durationInFrames={55}>
          <Footage
            shots={[[0, 'edit60/start']]}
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
        <Sequence name="Images" from={2214} durationInFrames={84}>
          <Illustrations />
        </Sequence>
        <Sequence name="Whiteboard" from={2298} durationInFrames={150}>
          <Trace />
        </Sequence>
        <Sequence name="Dictation" from={2448} durationInFrames={192}>
          <Dictate />
        </Sequence>
        <Sequence name="Check the references" from={2640} durationInFrames={99}>
          <Cite />
        </Sequence>
        <Sequence name="Build the PDF" from={2739} durationInFrames={99}>
          <Publish />
        </Sequence>
        <Sequence name="Collaboration" from={2838} durationInFrames={141}>
          <Share />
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
          [0.27, 2.64, 'What gives an orbit its shape?'],
          [2.67, 4.99, 'Let’s write the answer in Leafset.'],
          [5.06, 6.36, 'Continue locally.'],
          [6.4, 7.79, 'Start with a template,'],
          [7.84, 10.25, 'or import your own LaTeX project.'],
          [10.41, 12.42, 'Bring your own API key,'],
          [12.5, 15.31, 'or run a local model with Ollama.'],
          [15.39, 17.52, 'Claude sign-in is invite-only.'],
          [17.59, 20.52, 'ChatGPT plans need the Windows companion.'],
          [20.62, 23.34, 'Here, we’ll choose GPT-6.3 Astra'],
          [23.34, 25.12, 'with extra high reasoning.'],
          [25.24, 27.12, 'Let’s add a section'],
          [27.18, 29.55, 'explaining eccentricity.'],
          [29.69, 31.89, 'In Manual, review each edit.'],
          [32, 34.32, 'Assisted previews the whole change.'],
          [34.39, 36.87, 'Autopilot applies it after checks.'],
          [36.91, 38.28, 'Attach an image,'],
          [38.34, 40.78, 'sketch a diagram on the whiteboard,'],
          [40.89, 43.89, 'or dictate a question with Sarvam.'],
          [44.05, 45.61, 'Check your citations,'],
          [45.67, 47.09, 'build the PDF,'],
          [47.31, 49.53, 'and invite a coauthor to review it.'],
          [49.63, 51.8, 'Files stay local by default.'],
          [51.85, 54.79, 'AI requests send context to your provider.'],
          [54.91, 57.06, 'Try Leafset, send feedback,'],
          [57.18, 59.69, 'and support the project if it helps.'],
        ]}
      />
    </AbsoluteFill>
  )
}
