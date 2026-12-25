// Original Leafset recordings and pickups from the same narration session.
// Coordinates use seconds in the dry take, then seconds in the picture.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
const cut = process.argv[2]
if (!['feature', 'short', 'connector', 'studio30'].includes(cut)) throw Error('Unknown film cut')
const studio = cut === 'studio30',
  connector = cut === 'connector',
  short = connector || cut === 'short',
  duration = studio ? 30 : short ? 15 : 120
const root = fileURLToPath(new URL('../', import.meta.url))
const recording = (n) =>
  path.join(
    root,
    (['lines', 'connector', 'studio30', 'extra30'].includes(n)
      ? '.cache/calm/'
      : '.cache/launch/audio/') +
      n +
      '.wav',
  )
const output = path.join(root, 'film/public/cut', cut + '.wav')
const productTakes = {
  connector: [['connector', 0, 15, 0]],
  studio30: [
    ['studio30', 0, 6.17, 0],
    ['studio30', 6.19, 11.06, 6.19],
    ['studio30', 11.2, 17.37, 11.2],
    ['studio30', 17.48, 21.53, 17.48],
    ['extra30', 0.09, 2.29, 21.59],
    ['extra30', 2.46, 5.12, 23.7],
    ['extra30', 5.53, 8.06, 26.5],
  ],
}
const segments = productTakes[cut]
  ? productTakes[cut]
  : short
    ? [
        ['lines', 76.71, 81.56, 0.12],
        ['lines', 82.22, 86.81, 4.83],
        ['lines', 0.38, 4.8, 9.42],
      ]
    : [
        ['lines', 0.23, 9.91, 0.2],
        ['v0', 13.79, 15.58, 10.2],
        ['start', 15.6, 19.42, 12.03],
        ['v1', 4.81, 11.06, 15.98],
        ['v3', 10.74, 15.51, 22.11],
        ['v3', 15.61, 19.23, 26.98],
        ['lines', 87.75, 92.65, 30.67],
        ['lines', 16.17, 20.05, 35.72],
        ['v4', 9.59, 12.2, 39.69],
        ['v4', 14.51, 19.41, 43.02],
        ['v9', 0, 10.61, 48.35],
        ['v9', 10.64, 19.34, 59.05],
        ['lines', 29.46, 34.53, 67.9],
        ['lines', 40.34, 44.54, 73.1],
        ['lines', 35.06, 39.95, 77.4],
        ['v6', 0, 4.69, 82.56],
        ['v6', 4.73, 9.06, 88.72],
        ['v6', 14.84, 19.2, 94.03],
        ['lines', 54.53, 59.1, 98.56],
        ['lines', 59.57, 64.96, 103.45],
        ['lines', 65.7, 70.02, 109.14],
        ['outro', 14.54, 19.44, 114.25],
      ]
const productClicks = {
  connector: [1.85, 3.65],
  studio30: [4.1, 5.7, 6.77, 8.25, 9.64, 10.93, 14.58, 18.69, 19.88, 21.36, 22.54, 24.02, 25.23, 26.5],
}
const clicks = productClicks[cut]
  ? productClicks[cut]
  : short
    ? [1.53, 3.91, 7.03, 9.41]
    : [
        20.15, 24.98, 28.21, 31.35, 32.83, 34.63, 39.95, 42.916667, 53.86, 62.34, 66.1, 70.486667,
        74.243333, 81.513333, 83.72, 86.57, 87.66, 92.66, 96.02, 100.62, 103.5, 106.37, 111.87,
      ]
const typing =
  short || studio
    ? []
    : [
        [23.1, 24.3],
        [36.22, 39.26],
        [70.65, 71.16],
        [71.6, 72.4],
        [93.06, 94.05],
        [110.16, 110.85],
      ]
const turns = studio
  ? [2.78, 17.43]
  : connector
    ? [4.49, 6.12]
    : short
      ? []
      : [10.14, 47.9, 59.08, 82.16, 109, 114.05]
const run = (args, input = '') => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'info', '-nostats', ...args], {
    input,
    encoding: 'utf8',
    windowsHide: true,
  })
  if (r.status) throw Error(r.stderr.slice(-900))
  return r.stderr
}
function loud(s) {
  const r = s.split('Summary:').at(-1)
  return {
    lu: Number(r.match(/I:\s+(-?[\d.]+) LUFS/)?.[1]),
    peak: Number(r.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1]),
  }
}
const inputs = [],
  filters = [],
  voice = [],
  foley = []
function snd(file, start, len, time, gain, bank, loop = false) {
  const k = inputs.length / 4,
    tag = 's' + k
  inputs.push('-ss', String(start), '-i', file)
  filters.push(
    '[' +
      k +
      ':a]' +
      (loop ? 'atrim=duration=0.905,aloop=loop=-1:size=43440,' : '') +
      'atrim=duration=' +
      len +
      ',asetpts=PTS-STARTPTS,aresample=48000,highpass=f=' +
      (bank === voice ? 68 : 150) +
      ',volume=' +
      gain +
      'dB,afade=t=in:d=0.011,afade=t=out:st=' +
      (len - 0.035) +
      ':d=0.03,adelay=' +
      Math.round(time * 48000) +
      'S:all=1[' +
      tag +
      ']',
  )
  bank.push('[' + tag + ']')
}
for (const [name, a, b, t] of segments) {
  const f = recording(name),
    len = b - a
  const l = loud(
    run([
      '-ss',
      String(a),
      '-t',
      String(len),
      '-i',
      f,
      '-af',
      'ebur128=peak=true:framelog=verbose',
      '-f',
      'null',
      '-',
    ]),
  )
  const gain = (-16.8 - l.lu).toFixed(2)
  console.log(t, name, a, len.toFixed(2), gain)
  snd(f, a, len, t, gain, voice)
}
for (const t of clicks) snd(recording('foley'), 0.418, 0.285, t - 0.07, 11.5, foley)
for (const [a, b] of typing) snd(recording('foley'), 3.686, b - a + 0.07, a - 0.068, 9, foley, true)
for (const t of turns) snd(recording('foley'), 9.652, 0.38, t - 0.07, 3.5, foley)
const bed = inputs.length / 4
inputs.push('-i', path.join(root, '.cache/piano', short ? 'sarvam.wav' : 'feature.wav'))
filters.push(
  voice.join('') +
    'amix=inputs=' +
    voice.length +
    ':normalize=0,acompressor=threshold=0.21:ratio=1.55:attack=14:release=155:makeup=1.07,apad=whole_dur=' +
    duration * 48000 +
    ',asplit[narration][key]',
)
filters.push(foley.join('') + 'amix=inputs=' + foley.length + ':normalize=0[fx]')
// Let the three quiet closing notes carry under the final title.
const coda = studio
  ? 'atrim=duration=30,afade=t=out:st=25.78:d=4.22:curve=hsin'
  : short
    ? 'anull'
    : "volume='1+1.82*clip((t-111.5)/4.7,0,1)':eval=frame"
filters.push(
  '[' + bed + ':a]' + coda + '[score]',
  '[score][key]sidechaincompress=threshold=0.045:ratio=1.28:attack=55:release=455[music]',
)
filters.push(
  '[music][narration][fx]amix=inputs=3:duration=first:normalize=0,afade=t=out:st=' +
    (duration - 0.3) +
    ':d=0.3',
)
function mix(last, extra) {
  const chain = filters.join(';\n') + ',' + last + ',ebur128=peak=true:framelog=verbose[master]'
  return loud(run([...inputs, '-/filter_complex', 'pipe:0', '-map', '[master]', ...extra], chain))
}
const level = mix('anull', ['-f', 'null', '-'])
const master = mix(
  'volume=' +
    (-15.7 - level.lu).toFixed(2) +
    'dB,aresample=192000,alimiter=limit=0.795:level=false:attack=5:release=95:latency=1,aresample=48000,atrim=end_sample=' +
    duration * 48000,
  ['-c:a', 'pcm_s24le', '-y', output],
)
console.log({ level, master })
if (!fs.existsSync(output) || Math.abs(master.lu + 15.7) > 0.4 || master.peak > -1)
  throw Error('Master needs review')
