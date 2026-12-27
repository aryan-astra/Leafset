import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { writeAppNotices } from './app-notices.mjs'

const platform = process.argv[2]
if (!['android', 'desktop'].includes(platform)) throw Error('Choose desktop or android.')
const root = resolve(import.meta.dirname, '..')
const outDir = join(root, platform === 'android' ? '.cache/app-web' : '.cache/desktop-web')
const version =
  process.env.LEAFSET_VERSION || JSON.parse(await readFile(join(root, 'package.json'))).version
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a numeric release version.')

// Never include .env files, a previous build or a developer's provider registrations.
for (const key of Object.keys(process.env)) if (key.startsWith('VITE_')) delete process.env[key]
Object.assign(process.env, {
  VITE_LEAFSET_APP: platform,
  VITE_LEAFSET_VERSION: version,
  VITE_LEAFSET_REPOSITORY: 'https://github.com/aryan-astra/Leafset',
})
await build({
  root,
  envDir: false,
  // The WebView on a supported Android image can predate the standard
  // library APIs used by PDF.js. Keep its worker on the same compatibility build.
  resolve: {
    alias:
      platform === 'android'
        ? [
            { find: /^pdfjs-dist$/, replacement: 'pdfjs-dist/legacy/build/pdf.mjs' },
            {
              find: /^pdfjs-dist\/build\/pdf\.worker\.min\.mjs(?=\?|$)/,
              replacement: 'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
            },
          ]
        : [],
  },
  build: { outDir, emptyOutDir: true, copyPublicDir: false, sourcemap: false },
})
// Match the browser edition's TeX Live Recommended set. Native apps keep the original
// WASM and package files intact since they have no single-file hosting limit.
const folder = 'core/busytex'
await mkdir(join(outDir, folder), { recursive: true })
for (const asset of [
  'busytex_worker.js',
  'busytex_pipeline.js',
  'busytex.js',
  'busytex.wasm',
  'busytex_biber.js',
  'biber.js',
  'biber.wasm',
  'biber.data',
  'texlive-recommended.data',
  'texlive-recommended.js',
  'texlive-recommended.js.providespackage.txt',
  'texlive-recommended.profile',
  'texlive-recommended.txt',
  'versions.txt',
  'texmf.cnf',
  'texmfrepo.txt',
]) {
  await copyFile(join(root, 'public', folder, asset), join(outDir, folder, asset))
}
await writeAppNotices(outDir)
console.log('Prepared Leafset', platform, version, 'in', outDir)
