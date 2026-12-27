import { createHash, randomUUID, verify } from 'node:crypto'
import { mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { gunzipSync } from 'node:zlib'

export const repo = 'aryan-astra/Leafset'
const base = 'https://github.com/' + repo + '/releases/download/'
const hosts = new Set([
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
])
const hex = /^[a-f0-9]{64}$/
const mb = 1024 * 1024
const fail = () => {
  throw Error('Could not verify this Leafset release.')
}
export const sha256 = (data) => createHash('sha256').update(data).digest('hex')

export function parts(version) {
  if (
    typeof version !== 'string' ||
    !/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.test(version)
  )
    fail()
  const [major, minor, patch] = version.split('.').map(Number)
  if (major > 2099) fail()
  return major * 1_000_000 + minor * 1000 + patch
}

export function assetNames(version) {
  parts(version)
  const prefix = 'Leafset-' + version + '-'
  return {
    'win32-x64': prefix + 'windows-x64.exe',
    'linux-x64': prefix + 'linux-x64.AppImage',
    'linux-x64-deb': prefix + 'linux-amd64.deb',
    'darwin-x64': prefix + 'macos-x64.dmg',
    'darwin-arm64': prefix + 'macos-arm64.dmg',
    android: prefix + 'android.apk',
    web: prefix + 'desktop.web.gz',
  }
}

export function desktopTarget(platform, arch, appImage) {
  return platform + '-' + arch + (platform === 'linux' && !appImage ? '-deb' : '')
}

export function parseManifest(envelope, publicKey) {
  const { payload, signature } = JSON.parse(envelope)
  if (
    typeof payload !== 'string' ||
    !verify(null, Buffer.from(payload), publicKey, Buffer.from(signature, 'base64'))
  )
    fail()
  const { product, version, runtime, files } = JSON.parse(payload)
  if (product !== repo || !hex.test(runtime)) fail()
  const names = assetNames(version)
  for (const [target, name] of Object.entries(names)) {
    const asset = files[name]
    if (
      !hex.test(asset?.sha256) ||
      !Number.isSafeInteger(asset.size) ||
      asset.size < 1 ||
      asset.size > (target === 'web' ? 16 : 1024) * mb
    )
      fail()
  }
  return { version, runtime, files }
}

export function chooseUpdate(release, installed, platform) {
  if (parts(release.version) <= parts(installed.version)) return
  const web = release.runtime === installed.runtime
  const names = assetNames(release.version)
  const key = web ? 'web' : platform
  if (!Object.hasOwn(names, key)) fail()
  const name = names[key]
  const { size, sha256 } = release.files[name]
  return {
    name,
    size,
    sha256,
    web,
    version: release.version,
    url: base + 'v' + release.version + '/' + name,
  }
}

export function decodeWeb(bytes, expected) {
  if (!expected.web || bytes.length !== expected.size || sha256(bytes) !== expected.sha256) fail()
  const entries = JSON.parse(gunzipSync(bytes, { maxOutputLength: 48 * mb }).toString('utf8'))
  if (!Array.isArray(entries) || entries.length > 2000) fail()
  const files = new Map()
  for (const [name, data] of entries) {
    if (
      !/^(?:assets\/[\w-][\w.-]*|index\.html|favicon\.(?:ico|svg)|apple-touch-icon\.png|leafset-social\.jpg|THIRD-PARTY-NOTICES\.txt)$/.test(
        name,
      ) ||
      files.has(name) ||
      typeof data !== 'string'
    )
      fail()
    files.set(name, Buffer.from(data, 'base64'))
  }
  if (!files.get('index.html')?.length || !files.get('THIRD-PARTY-NOTICES.txt')?.length) fail()
  return files
}

// A release can redirect to short-lived GitHub asset URLs. Do not send local
// credentials or session cookies to GitHub, and never follow an arbitrary redirect.
async function github(url, signal, request) {
  for (let i = 0; i < 5; i++) {
    const parsed = new URL(url)
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      !(hosts.has(parsed.hostname) || (i === 0 && parsed.hostname === 'api.github.com'))
    )
      fail()
    const res = await request(parsed, {
      signal,
      redirect: 'manual',
      credentials: 'omit',
      headers: { 'User-Agent': 'Leafset-Updater' },
    })
    if (res.status === 200) return res.body
    await res.body?.cancel()
    if (![301, 302, 303, 307, 308].includes(res.status) || !res.headers.has('location'))
      throw Error('Could not reach GitHub Releases.')
    url = new URL(res.headers.get('location'), parsed)
  }
  fail()
}

async function text(url, request, limit) {
  const body = await github(url, AbortSignal.timeout(12000), request)
  const data = []
  let length = 0
  for await (const chunk of body) {
    length += chunk.byteLength
    if (length > limit) fail()
    data.push(chunk)
  }
  return Buffer.concat(data).toString('utf8')
}

export async function latest(installed, platform, publicKey, request = fetch) {
  const release = JSON.parse(
    await text('https://api.github.com/repos/' + repo + '/releases/latest', request, mb),
  )
  if (release.draft !== false || release.prerelease !== false || !release.tag_name?.startsWith('v'))
    fail()
  const version = release.tag_name.slice(1)
  if (parts(version) <= parts(installed.version)) return
  const envelope = await text(base + 'v' + version + '/Leafset-updates.json', request, 32 * 1024)
  const manifest = parseManifest(envelope, publicKey)
  if (manifest.version !== version) fail()
  const asset = chooseUpdate(manifest, installed, platform)
  return { envelope, asset }
}

export async function download(asset, path, { signal, progress, request = fetch } = {}) {
  const hash = createHash('sha256')
  let bytes = 0
  // Create exclusively, then remove only the partial file this operation owns.
  const handle = await open(path, 'wx', 0o600)
  try {
    const body = await github(asset.url, signal, request)
    await pipeline(
      body,
      async function* (chunks) {
        for await (const chunk of chunks) {
          bytes += chunk.byteLength
          if (bytes > asset.size) fail()
          hash.update(chunk)
          progress?.(bytes / asset.size)
          yield chunk
        }
      },
      handle.createWriteStream({ flush: true }),
      { signal },
    )
    if (bytes !== asset.size || hash.digest('hex') !== asset.sha256) fail()
  } catch (error) {
    await handle.close()
    await rm(path, { force: true })
    throw error
  }
}

// The signed manifest is the commit point. Until it is atomically replaced,
// a crash or full disk leaves the previous verified bundle usable.
export async function activateWeb(dir, asset, file, envelope) {
  decodeWeb(await readFile(file), asset)
  await mkdir(dir, { recursive: true })
  await rename(file, join(dir, asset.name))
  const tmp = join(dir, randomUUID() + '.tmp')
  await writeFile(tmp, envelope, { flag: 'wx', flush: true, mode: 0o600 })
  await rename(tmp, join(dir, 'active.json'))
}

export async function currentWeb(dir, installed, publicKey) {
  const pointer = join(dir, 'active.json')
  try {
    if ((await stat(pointer)).size > 32768) fail()
    const release = parseManifest(await readFile(pointer, 'utf8'), publicKey)
    const asset = chooseUpdate(release, installed)
    if (!asset?.web) return installed
    const file = join(dir, asset.name)
    if ((await stat(file)).size !== asset.size) fail()
    return { ...installed, version: release.version, web: decodeWeb(await readFile(file), asset) }
  } catch {
    // A missing, damaged or incompatible patch must never prevent an offline launch.
    return installed
  }
}
