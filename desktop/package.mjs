import builder from 'electron-builder'
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { assetNames, decodeWeb, sha256 } from './updates.mjs'

const desktop = import.meta.dirname
const root = resolve(desktop, '..')
const web = join(root, '.cache/desktop-web')
const output = join(root, '.cache/packages')
const pkg = JSON.parse(await readFile(join(root, 'package.json')))
const version = process.env.LEAFSET_VERSION || pkg.version
const names = assetNames(version)
const platform = process.platform + '-' + process.arch
if (!names[platform]) throw Error('Unsupported desktop build target: ' + platform)
const appFiles = ['main.mjs', 'install.mjs', 'preload.cjs', 'updates.mjs', 'update-key.pub']
const serverFiles = [
  'server.mjs',
  'functions/api/feedback.js',
  'LICENSE',
  ...[
    'agent',
    'brand-files',
    'chatgpt',
    'claude-identity',
    'cloud',
    'connections',
    'feedback-proxy',
    'literature',
    'local-oauth',
    'modelMetadata',
    'prompts',
    'providers',
    'repository',
    'sarvam',
    'storage-auth',
    'storage-http',
    'tokenUsage',
    'workspace',
  ].map((name) => 'scripts/' + name + '.mjs'),
]

// A patch may replace the web UI only if the installed main process, protocol,
// compiler, packaging and dependencies are identical. Ignore checkout line endings.
const fingerprint = createHash('sha256')
for (const path of [
  ...serverFiles,
  ...[...appFiles, 'package.mjs', 'package-lock.json'].map((p) => 'desktop/' + p),
  'scripts/prepare-core.mjs',
  'scripts/build-app.mjs',
  'src/librarySchema.ts',
]) {
  const source = (await readFile(join(root, path), 'utf8')).replaceAll('\r\n', '\n')
  fingerprint.update(path + '\0' + sha256(source))
}
const runtime = fingerprint.digest('hex')
await mkdir(output, { recursive: true })
const targets = [
  'index.html',
  'THIRD-PARTY-NOTICES.txt',
  'favicon.svg',
  'favicon.ico',
  'apple-touch-icon.png',
  'leafset-social.jpg',
  ...(await readdir(join(web, 'assets'))).sort().map((name) => 'assets/' + name),
]
const entries = []
for (const name of targets) entries.push([name, (await readFile(join(web, name))).toString('base64')])
const data = gzipSync(JSON.stringify(entries), { level: 9 })
const decoded = decodeWeb(data, { size: data.length, sha256: sha256(data), web: true })
if (!decoded.get('THIRD-PARTY-NOTICES.txt').includes('Leafset ' + version + ' '))
  throw Error('Stale web build')
await writeFile(join(output, names.web), data)
await writeFile(join(output, platform + '.runtime'), runtime)
console.log('Desktop web package', data.length, 'bytes, runtime', runtime)
if (!process.argv.includes('--web-only')) {
  // Only the enumerated sources and freshly generated assets enter the package.
  // No repository checkout, .env, developer SDK cache or provider files.
  const { Platform, build } = builder
  const dir = process.argv.includes('--dir')
  const target = { win32: 'nsis', linux: ['AppImage', 'deb'], darwin: 'dmg' }[process.platform]
  const icon = join(root, 'public/favicon.svg')
  await build({
    projectDir: desktop,
    targets: Platform.current().createTarget(dir ? 'dir' : target),
    publish: 'never',
    config: {
      appId: 'app.leafset.desktop',
      productName: 'Leafset',
      artifactName: names[platform],
      extraMetadata: { version, leafsetRuntime: runtime },
      directories: { output },
      npmRebuild: false,
      asar: true,
      files: [
        ...appFiles,
        { from: root, to: '.', filter: serverFiles },
        { from: web, to: 'dist', filter: targets },
      ],
      extraResources: [{ from: join(web, 'core'), to: 'core' }],
      electronFuses: {
        runAsNode: false,
        enableCookieEncryption: true,
        enableNodeOptionsEnvironmentVariable: false,
        enableNodeCliInspectArguments: false,
        enableEmbeddedAsarIntegrityValidation: process.platform !== 'linux',
        onlyLoadAppFromAsar: true,
        grantFileProtocolExtraPrivileges: false,
      },
      win: { icon },
      nsis: {
        oneClick: true,
        perMachine: false,
        deleteAppDataOnUninstall: false,
        createDesktopShortcut: true,
      },
      linux: { icon, category: 'Office' },
      deb: {
        artifactName: names['linux-x64-deb'],
        maintainer: 'Leafset contributors <aryan-astra@users.noreply.github.com>',
      },
      mac: { icon, category: 'public.app-category.productivity', identity: '-', hardenedRuntime: false },
    },
  })
}
