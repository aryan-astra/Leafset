import { createGzip } from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const release =
  'https://github.com/TeXlyre/texlyre-busytex/releases/download/assets-v1.4.1/busytex-assets.tar.gz'
const digest = '4f63731fe4ec9238d877846074ab424350add6f6e956944def389e6752d2c78b'
const maxAssetBytes = 25 * 1024 ** 2
const partBytes = 24 * 1024 ** 2
const splitAssets = {
  'busytex.wasm': 'application/wasm',
  'texlive-recommended.data': 'application/octet-stream',
}
const unchangedAssets = [
  'busytex.js',
  'busytex_biber.js',
  'biber.js',
  'biber.wasm',
  'biber.data',
  'texlive-recommended.profile',
  'texlive-recommended.txt',
  'versions.txt',
]
// Include the exact fetch sites from the pinned release so upgrades fail visibly if they change.
const patches = {
  'busytex_pipeline.js': [
    'fetch(busytex_wasm).then(response => {',
    'fetchBusyTexAsset(busytex_wasm).then(response => {',
  ],
  'texlive-recommended.js': [
    'var response = await fetch(packageName);',
    'var response = await fetchBusyTexAsset(packageName);',
  ],
}

async function archiveDigest(path) {
  const hash = createHash('sha256')
  for await (const part of createReadStream(path)) hash.update(part)
  return hash.digest('hex')
}

export async function getArchive(path, scratch) {
  async function verify(file) {
    if ((await archiveDigest(file)) !== digest) throw Error(`BusyTeX archive digest mismatch: ${file}`)
  }
  try {
    await verify(path)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    console.log('Downloading the pinned BusyTeX archive (522 MB)')
    const archive = join(scratch, 'busytex.tar.gz')
    const response = await fetch(release)
    if (!response.ok) throw Error(`BusyTeX archive download failed (HTTP ${response.status})`)
    await pipeline(response.body, createWriteStream(archive))
    await verify(archive)
    await rename(archive, path)
  }
}

// Also emitted as readable source for the classic BusyTeX worker.
export function createBusyTexAssetFetch(assets, workerUrl, fetchPart) {
  const directory = new URL('.', workerUrl)
  const files = new Map(
    Object.entries(assets).map(([name, asset]) => [new URL(name, directory).href, asset]),
  )
  return async function fetchBusyTexAsset(input) {
    const asset = files.get(new URL(input, directory).href)
    if (!asset) throw Error(`No BusyTeX parts for ${input}`)
    let index = 0
    const bytes = new ReadableStream({
      async pull(controller) {
        const [raw, size, packed] = asset.parts[index++]
        const compressed = packed && typeof DecompressionStream === 'function'
        const path = compressed ? packed : raw
        const response = await fetchPart(new URL(path, directory), { redirect: 'error' })
        if (!response.ok) throw Error(`BusyTeX part ${path} returned HTTP ${response.status}`)
        const data = compressed
          ? new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
          : response
        const part = new Uint8Array(await data.arrayBuffer())
        if (part.byteLength !== size) throw Error(`BusyTeX part ${path} has the wrong size`)
        controller.enqueue(part)
        if (index === asset.parts.length) controller.close()
      },
    })
    return new Response(bytes, {
      headers: { 'Content-Type': asset.type, 'Content-Length': String(asset.size) },
    })
  }
}

async function stageAssets(target) {
  const partDirectory = `parts-${digest.slice(0, 16)}`
  await mkdir(join(target, partDirectory))
  const manifest = {}
  for (const [name, type] of Object.entries(splitAssets)) {
    const file = join(target, name)
    const { size } = await stat(file)
    if (!size) throw Error(`Empty BusyTeX asset: ${name}`)
    const parts = []
    for (let start = 0; start < size; start += partBytes) {
      const length = Math.min(partBytes, size - start)
      const path = `${partDirectory}/${name}.${parts.length}.bin`
      await pipeline(
        createReadStream(file, { start, end: start + length - 1 }),
        createWriteStream(join(target, path)),
      )
      // Keep raw URLs for older browsers and open tabs running the previous loader.
      const compressed = path.slice(0, -4) + '.gzip.bin'
      await pipeline(
        createReadStream(join(target, path)),
        createGzip({ level: 6 }),
        createWriteStream(join(target, compressed)),
      )
      if ((await stat(join(target, compressed))).size < length) parts.push([path, length, compressed])
      else {
        await rm(join(target, compressed))
        parts.push([path, length])
      }
    }
    manifest[name] = { size, type, parts }
    await rm(file)
  }
  const notice =
    '// Leafset, 2026-12-24: load split static files in the browser worker. See SOURCES.txt.\n'
  const workerLoader = `${notice}const fetchBusyTexAsset = (${createBusyTexAssetFetch.toString()})(
    ${JSON.stringify(manifest, null, 2)}, self.location.href, self.fetch.bind(self)
  );\n`
  await writeFile(join(target, 'leafset-asset-parts.js'), workerLoader)
  const workerPath = join(target, 'busytex_worker.js')
  const worker = await readFile(workerPath, 'utf8')
  await writeFile(workerPath, notice + "importScripts('leafset-asset-parts.js');\n" + worker)
  for (const [name, [before, after]] of Object.entries(patches)) {
    const text = await readFile(join(target, name), 'utf8')
    if (text.split(before).length !== 2) throw Error(`Unexpected BusyTeX loader: ${name}`)
    await writeFile(join(target, name), notice + text.replace(before, after))
  }
  const notices = [
    ['node_modules/texlyre-busytex/LICENSE', 'LICENSE-AGPL.txt'],
    ['docs/busytex-source.txt', 'SOURCES.txt'],
    ['docs/texlive-licenses.txt', 'LICENSE-TeXLive.txt'],
    ['scripts/prepare-core.mjs', 'leafset-prepare-core.mjs.txt'],
  ]
  for (const [from, to] of notices) await copyFile(join(root, from), join(target, to))
  for (const path of await readdir(target, { recursive: true })) {
    if ((await stat(join(target, path))).size > maxAssetBytes)
      throw Error(`Static asset exceeds 25 MiB: ${path}`)
  }
}

export async function prepareCore(output = join(root, 'dist')) {
  const cache = join(root, '.cache')
  await mkdir(cache, { recursive: true })
  const staging = await mkdtemp(join(cache, 'busytex-'))
  try {
    const archive = join(cache, 'busytex.tar.gz')
    await getArchive(archive, staging)
    const names = [
      ...Object.keys(splitAssets),
      ...unchangedAssets,
      ...Object.keys(patches),
      'busytex_worker.js',
    ]
    const unpack = spawnSync(
      'tar',
      ['-xzf', archive, '-C', staging, ...names.map((name) => 'busytex/' + name)],
      { stdio: 'inherit' },
    )
    if (unpack.error) throw unpack.error
    if (unpack.status !== 0) throw Error('Could not extract the pinned BusyTeX archive')

    const staged = join(staging, 'busytex')
    const target = join(output, 'core', 'busytex')
    await stageAssets(staged)
    await rm(target, { recursive: true, force: true })
    await cp(staged, target, { recursive: true })
    console.log(`Prepared BusyTeX static assets in ${target}`)
  } finally {
    await rm(staging, { recursive: true, force: true, maxRetries: 3 })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await prepareCore(process.argv[2] ? resolve(process.argv[2]) : undefined)
}
