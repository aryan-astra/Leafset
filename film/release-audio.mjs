// node film/release-audio.mjs main|spot [cues.json|- [picture.mp4 out.mp4]]
// Cues are in seconds: { clicks: [at], turns: [at], typing: [[start, end]] }.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [cut, cues, picture, output, extra] = process.argv.slice(2)
if (!['main', 'spot'].includes(cut) || !!picture !== !!output || extra) {
  throw Error('Expected main|spot [cues.json|- [picture.mp4 out.mp4]]')
}
const main = cut === 'main'
const seconds = main ? 60 : 15
const source = join(import.meta.dirname, 'audio', 'release')
const dest = join(import.meta.dirname, 'public', 'showmix')
const master = join(dest, cut + '.wav')
const inputs = [
  '-i',
  join(source, main ? 'pluto-voice.wav' : 'spot-voice.wav'),
  '-i',
  join(source, main ? 'orbit.wav' : 'syllable.wav'),
]
const ff = ['-nostdin', '-hide_banner', '-nostats']
const options = { windowsHide: true, encoding: 'utf8' }

function probe(file, stream) {
  const fields = 'stream=codec_name,avg_frame_rate,nb_frames,sample_rate,channels,duration_ts'
  const args = ['-v', 'error', '-select_streams', stream, '-show_entries', fields, '-of', 'json', file]
  return JSON.parse(execFileSync('ffprobe', args, options)).streams[0]
}
for (const file of [inputs[1], inputs[3]]) {
  const info = probe(file, 'a:0')
  if (info?.sample_rate !== '48000' || info.channels !== 2 || info.duration_ts !== seconds * 48000) {
    throw Error(`Expected ${seconds} s of 48 kHz stereo in ${file}`)
  }
}
if (picture) {
  const info = probe(resolve(picture), 'v:0')
  if (
    info?.codec_name !== 'h264' ||
    info.avg_frame_rate !== '60/1' ||
    Number(info.nb_frames) !== seconds * 60
  ) {
    throw Error(`Expected ${seconds * 60} frames of H.264 at 60 fps`)
  }
}

// Ride individual phrases before compression. End each short dB ramp in the
// preceding breath. Small audio blocks keep the largest steps below 0.2 dB.
function ride(initial, moves) {
  let expression = String(initial)
  let prev = initial
  for (const [end, db] of moves) {
    expression += `+(${(db - prev).toFixed(2)})*clip((t-${(end - 0.2).toFixed(3)})/0.2,0,1)`
    prev = db
  }
  return `asetnsamples=n=240:p=0,volume='pow(10,(${expression})/20)':eval=frame`
}
const voice = main
  ? ride(13.5, [
      [5.1, 10.7],
      [6.48, 14.6],
      [10.46, 11.5],
      [15.47, 13.5],
      [17.65, 16.3],
      [21.4, 17.4],
      [25.3, 13.4],
      [27.3, 15.6],
      [29.76, 11.5],
      [30.66, 13.6],
      [32.13, 16.9],
      [34.45, 14.6],
      [38.44, 13.1],
      [41.53, 16.7],
      [45.8, 14.2],
      [47.2, 12.6],
      [49.72, 10.7],
      [53.15, 15],
      [55, 12.7],
      [56, 15],
      [57.69, 13.5],
      [58.8, 15.2],
    ])
  : ride(5.8, [
      [3.3, 7.3],
      [5.64, 8.1],
      [8.32, 9.4],
      [11.7, 7.1],
      [13.67, 8],
    ])
const score = main
  ? ride(5, [
      [14.96, 3.2],
      [37.48, 2.4],
      [52.46, 1.6],
      [54.85, 5.5],
    ])
  : ride(3.4, [
      [2.8, 1.4],
      [11.65, 4.5],
    ])

// Align the transient, keeping the original lead-in and tail. Loop a full
// eight-keystroke phrase from the recording for longer stretches of typing.
function effects() {
  if (!cues || cues === '-') return []
  const data = JSON.parse(readFileSync(cues, 'utf8').replace(/^\uFEFF/, ''))
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Expected a cue object')
  const { clicks = [], turns = [], typing = [] } = data
  const inRange = (t) => Number.isFinite(t) && t >= 0 && t < seconds
  if (
    ![clicks, turns, typing].every(Array.isArray) ||
    !clicks.every(inRange) ||
    !turns.every(inRange) ||
    !typing.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        inRange(pair[0]) &&
        Number.isFinite(pair[1]) &&
        pair[1] > pair[0] &&
        pair[1] <= seconds,
    )
  )
    throw Error('Invalid cue times in ' + cues)

  const clips = []
  function add(at, transient, length, db, loop = false) {
    const before = Math.min(at, 0.065)
    const duration = length + before
    const filters = [
      `atrim=start=${(transient - before).toFixed(6)}:duration=${loop ? 0.93 : duration}`,
      'asetpts=PTS-STARTPTS',
      ...(loop ? ['aloop=loop=-1:size=44640', `atrim=duration=${duration}`] : []),
      `volume=${db}dB`,
      'afade=t=in:d=0.003',
      `afade=t=out:st=${Math.max(0, duration - 0.015)}:d=0.015`,
      `adelay=${Math.round((at - before) * 48000)}S:all=1`,
    ]
    clips.push(filters.join(','))
  }
  for (const at of clicks) add(at, 0.488, 0.23, 22)
  for (const at of turns) add(at, 9.722, 0.32, 9)
  for (const [start, end] of typing) add(start, 3.754, end - start, 16.5, true)
  return clips
}

const filters = [
  `[0:a]afade=t=in:st=0.025:d=0.04,highpass=f=${main ? 67 : 85},` +
    `equalizer=f=175:w=1:t=q:g=0.8,equalizer=f=380:w=1:t=q:g=-1,${voice},` +
    'acompressor=threshold=0.15:ratio=2.2:attack=5:release=110:makeup=1.12,asplit[voice][key]',
  `[1:a]afade=t=in:d=0.008,highpass=f=32,equalizer=f=2500:w=0.7:t=q:g=-1.5,${score}[music]`,
  '[music][key]sidechaincompress=threshold=0.04:ratio=1.25:attack=26:release=520[bed]',
]
const clips = effects()
if (clips.length) {
  inputs.push('-i', join(source, 'foley.wav'))
  filters.push(`[2:a]highpass=f=145,asplit=${clips.length}` + clips.map((_, i) => `[f${i}]`).join(''))
  clips.forEach((clip, i) => filters.push(`[f${i}]${clip}[cue${i}]`))
}
filters.push(
  '[voice][bed]' +
    clips.map((_, i) => `[cue${i}]`).join('') +
    `amix=inputs=${clips.length + 2}:duration=first:normalize=0,afade=t=out:st=${seconds - 0.2}:d=0.2`,
)

// Read the graph from stdin so large cue lists don't exceed Windows CLI limits.
// Measure before mastering, then check the actual limited, downsampled signal.
function render(chain, args) {
  const input = filters.join(';\n') + ',' + chain + ',ebur128=peak=true:framelog=verbose[out]'
  const result = spawnSync(
    'ffmpeg',
    [...ff, ...inputs, '-/filter_complex', 'pipe:0', '-map', '[out]', ...args],
    { ...options, input },
  )
  if (result.error) throw result.error
  if (result.status !== 0) throw Error(result.stderr)
  const summary = result.stderr.split('Summary:').at(-1)
  const lufs = Number(summary.match(/I:\s+(-?[\d.]+) LUFS/)?.[1])
  const peak = Number(summary.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1])
  if (!Number.isFinite(lufs + peak)) throw Error('Cannot measure mix\n' + summary)
  return { lufs, peak }
}
const raw = render('anull', ['-f', 'null', '-'])
mkdirSync(dest, { recursive: true })
const final = render(
  `volume=${(-15 - raw.lufs).toFixed(1)}dB,aresample=192000,` +
    'alimiter=limit=0.8:attack=5:release=85:level=false:latency=1,aresample=48000,' +
    `atrim=end_sample=${seconds * 48000}`,
  ['-y', '-c:a', 'pcm_s24le', master],
)
console.log(`${master}  ${final.lufs} LUFS  ${final.peak} dBTP`)
if (Math.abs(final.lufs + 15) > 0.3 || final.peak > -1) throw Error('Check master level')

if (picture) {
  execFileSync(
    'ffmpeg',
    [
      ...ff,
      '-loglevel',
      'error',
      '-n',
      '-i',
      resolve(picture),
      '-i',
      master,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '320k',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-metadata:s:v:0',
      'handler_name=Leafset',
      '-metadata:s:a:0',
      'handler_name=English stereo',
      '-metadata:s:a:0',
      'language=eng',
      '-movflags',
      '+faststart',
      '-f',
      'mp4',
      resolve(output),
    ],
    { ...options, stdio: 'inherit' },
  )
}
