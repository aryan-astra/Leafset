import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { writeAppNotices } from '../scripts/app-notices.mjs'

test('offline app notices match the release and preserve compiler files', async (t) => {
  const output = await mkdtemp(join(tmpdir(), 'leafset-notices-'))
  t.after(() => rm(output, { recursive: true, force: true }))
  const core = join(output, 'core/busytex')
  await mkdir(core, { recursive: true })
  await writeFile(join(core, 'busytex_worker.js'), 'unchanged')
  const read = (name) => readFile(join(output, name), 'utf8')

  await writeAppNotices(output)
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  const version = process.env.LEAFSET_VERSION || pkg.version
  const sources = await read('core/busytex/SOURCES.txt')
  assert.ok(sources.includes(`https://github.com/aryan-astra/Leafset/tree/v${version}`))
  assert.ok(sources.includes(`TeXlyre-BusyTeX ${pkg.dependencies['texlyre-busytex']}`))
  assert.match(sources, /Upstream NOTICE[\s\S]+Fares Abawi/)
  assert.match(sources, /biber\/modules\.txt/)
  assert.match(sources, /texlive-recommended\.profile/)
  assert.doesNotMatch(sources, /leafset-asset-parts|leafset-prepare-core/)
  assert.match(await read('core/busytex/LICENSE-AGPL.txt'), /GNU AFFERO GENERAL PUBLIC LICENSE/)
  assert.match(await read('core/busytex/LICENSE-TeXLive.txt'), /COPYING CONDITIONS FOR TeX Live/)

  const notices = await read('THIRD-PARTY-NOTICES.txt')
  assert.ok(notices.startsWith(sources))
  for (const file of await readdir(new URL('../docs/licenses/', import.meta.url))) {
    const license = await readFile(new URL(`../docs/licenses/${file}`, import.meta.url), 'utf8')
    assert.ok(notices.includes(license.replaceAll('\r\n', '\n')), file)
  }
  for (const [name, dependency] of Object.entries(pkg.dependencies)) {
    assert.ok(notices.includes(`${name}@${dependency} —`), name)
  }
  assert.match(notices, /scheduler@/)
  assert.match(notices, /KaTeX_AMS/)
  assert.match(notices, /The Inter Project Authors/)
  assert.match(notices, /JetBrains Mono Project Authors/)
  assert.match(notices, /Cole Bemis/)
  assert.doesNotMatch(notices, /playwright@|node_modules[\\/]/)

  await writeAppNotices(output)
  assert.equal(await read('THIRD-PARTY-NOTICES.txt'), notices)
  assert.equal(await read('core/busytex/busytex_worker.js'), 'unchanged')
  assert.deepEqual((await readdir(output)).sort(), ['THIRD-PARTY-NOTICES.txt', 'core'])
})
