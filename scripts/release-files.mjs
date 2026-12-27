import { createReadStream } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash, createPrivateKey, sign } from 'node:crypto'
import { assetNames, parseManifest, repo } from '../desktop/updates.mjs'
import { join } from 'node:path'

const version = process.env.LEAFSET_VERSION
const names = assetNames(version)
const release = '.cache/release-files'
const platforms = ['win32-x64', 'darwin-x64', 'darwin-arm64', 'linux-x64']
const runtimes = await Promise.all(platforms.map((p) => readFile(join(release, p + '.runtime'), 'utf8')))
if (new Set(runtimes).size !== 1) throw Error('Desktop builds do not share one runtime fingerprint.')
const files = {}
for (const file of Object.values(names)) {
  const hash = createHash('sha256')
  let size = 0
  for await (const chunk of createReadStream(join(release, file))) {
    hash.update(chunk)
    size += chunk.length
  }
  files[file] = { size, sha256: hash.digest('hex') }
}

const key = createPrivateKey({
  key: Buffer.from(process.env.LEAFSET_UPDATE_SIGNING_KEY, 'base64'),
  format: 'der',
  type: 'pkcs8',
})
const payload = JSON.stringify({ product: repo, version, runtime: runtimes[0], files })
const envelope = JSON.stringify({
  payload,
  signature: sign(null, Buffer.from(payload), key).toString('base64'),
})
parseManifest(envelope, await readFile('desktop/update-key.pub'))
await writeFile(join(release, 'Leafset-updates.json'), envelope)
await writeFile(
  join(release, 'SHA256SUMS.txt'),
  Object.keys(files)
    .map((name) => files[name].sha256 + '  ' + name + '\n')
    .join(''),
)
const url = 'https://github.com/' + repo
const tag = 'v' + version
const link = (name, label) => '[' + label + '](' + url + '/releases/download/' + tag + '/' + name + ')'
const notes = [
  'Write, compile and export locally, including the first launch without internet. Remote providers and sync need a connection. You choose what to transfer.',
  '',
  '### Install Leafset',
  '',
  '- ' + link(names['win32-x64'], 'Windows x64 installer'),
  '- Linux x64 · ' +
    link(names['linux-x64-deb'], 'Debian / Ubuntu package') +
    ' or ' +
    link(names['linux-x64'], 'AppImage') +
    ' for systems with FUSE and unprivileged user namespaces.',
  '- macOS · ' +
    link(names['darwin-arm64'], 'Apple silicon') +
    ' or ' +
    link(names['darwin-x64'], 'Intel'),
  '- ' + link(names.android, 'Android 9 or later') + ' · signed APK for direct installation.',
  '',
  'Windows and macOS builds do not carry a commercial publisher certificate or Apple notarization. Your operating system may warn or block installation. Use the checksums and source links below.',
  '',
  'For future releases, open **Settings → Check for updates**. The updater verifies downloads before installation. The web package and JSON are for the updater.',
  '',
  '[Installation and storage](' +
    url +
    '/blob/' +
    tag +
    '/docs/apps.md) · [Source for ' +
    tag +
    '](' +
    url +
    '/tree/' +
    tag +
    ') · [Compiler sources and license notices](' +
    url +
    '/blob/' +
    tag +
    '/docs/app-notices.md) · ' +
    link('SHA256SUMS.txt', 'SHA-256 checksums'),
].join('\n')
await writeFile('.cache/release-notes.md', notes + '\n')
