import { readStars } from '../functions/api/repository.js'
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'vite'
import { prepareCore } from './prepare-core.mjs'

const outDir = process.env.CF_PAGES === '1' ? 'dist' : '.cache/hosted-dist'
process.env.VITE_LEAFSET_HOSTED = 'true'
process.env.VITE_LEAFSET_REPOSITORY = 'https://github.com/aryan-astra/Leafset'
process.env.VITE_LEAFSET_REVISION = /^[a-f0-9]{40}$/.test(process.env.CF_PAGES_COMMIT_SHA || '')
  ? process.env.CF_PAGES_COMMIT_SHA
  : 'main'
await build({ build: { outDir, emptyOutDir: true, sourcemap: false } })
// Link unfurlers read the HTML before React runs. Give each public page its own identity.
const home = await readFile(join(outDir, 'index.html'), 'utf8')
const [, title] = home.match(/<title>([^<]+)<\/title>/)
const [, description] = home.match(/name="description"\s+content="([^"]+)"/)
const [, canonical] = home.match(/rel="canonical"\s+href="([^"]+)"/)
for (const [name, summary] of [
  ['Privacy', 'How Leafset handles your files, optional diagnostics and connected services.'],
  ['Terms', 'Terms for using Leafset, sharing projects and connecting third-party services.'],
]) {
  const path = name.toLowerCase()
  const page = home
    .replaceAll(title, name + ' · Leafset')
    .replaceAll(description, summary)
    .replaceAll('"' + canonical + '"', '"' + new URL(path, canonical).href + '"')
  await writeFile(join(outDir, path + '.html'), page)
}
await writeFile(
  join(outDir, '404.html'),
  '<!doctype html><meta charset="utf-8"><title>Page not found · Leafset</title><a href="/">Return to Leafset</a>',
)
await writeFile(
  join(outDir, '_routes.json'),
  JSON.stringify({
    version: 1,
    include: [
      '/api/feedback',
      '/api/insights',
      '/api/repository',
      '/api/literature',
      '/api/storage/*',
      '/api/auth/claude/*',
    ],
    exclude: [],
  }),
)
await copyFile('scripts/pages-headers.txt', join(outDir, '_headers'))
const stars = await readStars()
if (stars !== null) {
  await writeFile(
    join(outDir, 'repository.json'),
    JSON.stringify({ stars, asOf: new Date().toISOString() }),
  )
  console.log('Saved public GitHub star snapshot for offline API fallback')
}
await prepareCore(outDir)
