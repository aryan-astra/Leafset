// Assemble Sound stems. All sources are pre-recorded, no synthesis.
import { execFileSync as run, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('./audio/', import.meta.url)))
const files = [
  'start',
  'v0',
  'v1',
  'v2',
  'v3',
  'v8',
  'v4',
  'v9',
  'routes',
  'v11',
  'v6',
  'v10',
  'outro',
  'score',
  'foley',
]
const ff = (...args) => run('ffmpeg', ['-loglevel', 'error', '-nostdin', '-y', ...args])
const vol = (name, start, end) => {
  const r = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-ss',
      String(start),
      '-t',
      String(end - start),
      '-i',
      name + '.wav',
      '-af',
      'ebur128=peak=true:framelog=verbose',
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' },
  )
  if (r.status !== 0) throw Error(name)
  return Number(r.stderr.match(/I:\s+(-?[\d.]+) LUFS/)[1])
}
const tracks = [],
  filters = [],
  v = [],
  fx = []
function cut(name, start, end, at, db, bus = v) {
  const track = 'a' + tracks.length
  tracks.push('-i', name + '.wav')
  const len = end - start
  const edge = bus === v ? 0.009 : 0.004
  const gain = db ?? -16.7 - vol(name, start, end)
  filters.push(
    '[' +
      (tracks.length / 2 - 1) +
      ':a]atrim=start=' +
      start +
      ':end=' +
      end +
      ',asetpts=PTS-STARTPTS,highpass=f=68,volume=' +
      gain.toFixed(2) +
      'dB,afade=t=in:d=' +
      edge +
      ',afade=t=out:st=' +
      (len - edge - 0.003) +
      ':d=' +
      edge +
      ',adelay=' +
      Math.round(1000 * at) +
      ':all=1[' +
      track +
      ']',
  )
  bus.push('[' + track + ']')
}
for (const f of files) if (!fs.existsSync(f + '.wav')) throw Error('Missing ' + f)
cut('start', 1.57, 7.16, 0.91)
cut('start', 11.35, 13.87, 9.14)
cut('v0', 13.81, 15.64, 13.79)
cut('start', 15.7, 19.43, 15.54)
cut('v1', 1.12, 19.42, 20.62)
cut('v2', 0, 19.46, 39)
cut('v3', 1.86, 19.14, 60.36)
cut('v8', 0, 19.47, 78)
cut('v4', 1.1, 12.22, 98.6)
cut('v4', 14.49, 19.48, 111.99)
cut('v9', 0, 19.49, 117)
cut('routes', 0, 19.46, 136.5)
cut('v11', 0, 11.186, 156)
cut('v11', 12.36, 13.61, 167.304)
cut('v11', 13.62, 19.45, 169.62)
cut('v6', 0, 19.49, 175.5)
cut('v10', 0, 19.49, 195)
cut('outro', 0, 19.48, 214.5)
for (const at of [
  23.86, 26.02, 32.42, 38.01, 41.93, 49.38, 49.6, 54.05, 71.79, 81.68, 89.46, 98.1, 100.05, 104.21,
  106.83, 130.09, 132.43, 154.4, 165.48, 187.98, 191.95, 196.39, 196.76, 201.55, 204.49,
])
  cut('foley', 0.363, 0.758, at - 0.076, 10, fx)
for (const at of [74.79, 91.06, 115.93, 223]) cut('foley', 9.56, 10.1, at - 0.132, 3, fx)
for (const at of [33.57, 69.62, 98.5, 104.43, 185.03]) cut('foley', 3.52, 4.91, at - 0.18, 9, fx)
const i = tracks.length / 2
tracks.push('-i', 'score.wav')
const gain = -27.8 - vol('score', 0, 156)
filters.push(
  v.join('') +
    'amix=inputs=' +
    v.length +
    ':normalize=0,acompressor=threshold=0.25:ratio=1.6:attack=9:release=128:makeup=1.12,apad=whole_dur=237.5[voice]',
)
filters.push(fx.join('') + 'amix=inputs=' + fx.length + ':normalize=0[foley]')
filters.push(
  '[' + i + ':a]asplit=2[s1][s2]',
  '[s1]atrim=end=102.31,asetpts=PTS-STARTPTS[s1a]',
  '[s2]atrim=start=13.95,asetpts=PTS-STARTPTS[s2a]',
  '[s1a][s2a]acrossfade=d=4.65:c1=qsin:c2=qsin,volume=' +
    gain.toFixed(2) +
    'dB,afade=t=in:d=0.18,afade=t=out:st=232:d=5[bed]',
)
filters.push(
  '[voice][foley][bed]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.81:attack=5:release=80:level=false:latency=1,atrim=duration=237.5[out]',
)
fs.writeFileSync('mix-graph.txt', filters.join(';\n'))
ff(
  ...tracks,
  '-/filter_complex',
  'mix-graph.txt',
  '-map',
  '[out]',
  '-ar',
  '48000',
  '-c:a',
  'pcm_s24le',
  'mix.wav',
)
console.log('Final loudness', vol('mix', 0, 237.5))
