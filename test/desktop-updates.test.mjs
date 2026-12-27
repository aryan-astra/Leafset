import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import {
  activateWeb,
  assetNames,
  chooseUpdate,
  currentWeb,
  decodeWeb,
  desktopTarget,
  download,
  latest,
  parseManifest,
  parts,
  repo,
  sha256,
} from '../desktop/updates.mjs'

const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const binary = gzipSync(
  JSON.stringify([
    ['index.html', 'T0s='],
    ['THIRD-PARTY-NOTICES.txt', 'eA=='],
  ]),
)
const installed = { version: '0.2.9', runtime: sha256('installed') }
const version = '0.2.10'
const info = { size: binary.length, sha256: sha256(binary) }
const names = assetNames(version)
const release = {
  version,
  runtime: installed.runtime,
  product: repo,
  files: Object.fromEntries(Object.values(names).map((name) => [name, info])),
}
function signed(body) {
  const payload = JSON.stringify(body)
  return JSON.stringify({
    payload,
    signature: sign(null, Buffer.from(payload), privateKey).toString('base64'),
  })
}
const envelope = signed(release)
const platform = 'win32-x64'
const asset = chooseUpdate(release, installed, platform)

async function sandbox(t) {
  const path = await mkdtemp(join(tmpdir(), 'leafset-update-'))
  t.after(() => rm(path, { recursive: true, force: true }))
  return path
}

test('desktop updates reject unsigned, foreign, downgraded and malformed releases', () => {
  assert.throws(() => parseManifest(envelope.replace('0.2.10', '0.3.10'), publicKey))
  assert.throws(() => parseManifest(signed({ ...release, product: 'other' }), publicKey))
  assert.throws(() => parseManifest(signed({ ...release, files: {} }), publicKey))
  for (const bad of ['09.0.1', '0.1.99-rc', '1.1000.0', '1.2.3/..', '2100.0.0'])
    assert.throws(() => parts(bad))
  assert.equal(chooseUpdate(release, { ...installed, version: '0.2.10' }, platform), undefined)
  assert.equal(chooseUpdate(release, { ...installed, version: '0.3.0' }, platform), undefined)
  assert.equal(asset.name, names.web)
  for (const target of ['win32-x64', 'linux-x64', 'linux-x64-deb', 'darwin-arm64', 'darwin-x64']) {
    const next = chooseUpdate(release, { ...installed, runtime: sha256('different') }, target)
    assert.equal(next.name, names[target])
    assert.equal(next.web, false)
  }
})

test('Linux updates preserve the installed package format', () => {
  assert.equal(desktopTarget('linux', 'x64', '/apps/Leafset.AppImage'), 'linux-x64')
  assert.equal(desktopTarget('linux', 'x64'), 'linux-x64-deb')
  assert.equal(desktopTarget('win32', 'x64'), 'win32-x64')
  assert.equal(desktopTarget('darwin', 'arm64'), 'darwin-arm64')
})

test('only trusted GitHub assets for the exact version can install', async () => {
  const metadata = { tag_name: 'v' + version, draft: false, prerelease: false }
  const calls = []
  const fake = async (url, init) => {
    calls.push(url.href)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.headers.Authorization, undefined)
    if (url.host === 'api.github.com') return Response.json(metadata)
    if (url.host === 'github.com')
      return Response.redirect('https://release-assets.githubusercontent.com/depot')
    return new Response(envelope)
  }
  assert.deepEqual(await latest(installed, platform, publicKey, fake), { envelope, asset })
  assert.equal(calls[0], 'https://api.github.com/repos/' + repo + '/releases/latest')
  assert.equal(
    calls[1],
    'https://github.com/' + repo + '/releases/download/v' + version + '/Leafset-updates.json',
  )
  await assert.rejects(
    latest(installed, platform, publicKey, async () =>
      Response.redirect('https://github.com.example.com/bad'),
    ),
  )
  metadata.prerelease = true
  await assert.rejects(latest(installed, platform, publicKey, fake))
  metadata.prerelease = false
  metadata.tag_name = 'v0.2.11'
  await assert.rejects(latest(installed, platform, publicKey, fake))
  await assert.rejects(
    latest(installed, platform, publicKey, async () => {
      throw Error('offline')
    }),
    /offline/,
  )
})

test('staging verifies bytes and never overwrites an existing download', async (t) => {
  const dir = await sandbox(t)
  const path = join(dir, 'temporary')
  for (const bytes of [
    binary.subarray(1),
    Buffer.alloc(binary.length),
    Buffer.concat([binary, binary]),
  ]) {
    await assert.rejects(download(asset, path, { request: async () => new Response(bytes) }))
    await assert.rejects(readFile(path), { code: 'ENOENT' })
  }
  await download(asset, path, { request: async () => new Response(binary) })
  await assert.rejects(download(asset, path, { request: async () => new Response(binary) }), {
    code: 'EEXIST',
  })
  assert.deepEqual(await readFile(path), binary)
})

test('verified web updates activate offline, and a damaged patch falls back to bundled assets', async (t) => {
  const dir = await sandbox(t)
  assert.deepEqual(await currentWeb(dir, installed, publicKey), installed)
  const tmp = join(dir, 'incoming')
  await writeFile(tmp, binary)
  await activateWeb(dir, asset, tmp, envelope)
  const active = await currentWeb(dir, installed, publicKey)
  assert.equal(active.version, version)
  assert.equal(active.web.get('index.html').toString(), 'OK')
  const changed = { ...installed, runtime: sha256('upgraded') }
  assert.deepEqual(await currentWeb(dir, changed, publicKey), changed)
  await writeFile(join(dir, asset.name), Buffer.alloc(binary.length))
  assert.deepEqual(await currentWeb(dir, installed, publicKey), installed)
  await writeFile(join(dir, 'active.json'), 'invalid')
  assert.deepEqual(await currentWeb(dir, installed, publicKey), installed)
  const invalid = gzipSync(JSON.stringify([['../local.key', 'bA==']]))
  assert.throws(() => decodeWeb(invalid, { web: true, size: invalid.length, sha256: sha256(invalid) }))
})
