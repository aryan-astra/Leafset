import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright'
import { readFile } from 'node:fs/promises'
import { pack, unpack } from '../src/archive.ts'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const browser = await chromium.launch({ channel: 'chrome' })
const main = [
  '\\documentclass{article}',
  '\\begin{document}',
  ...Array.from({ length: 130 }, (_, i) => 'Paragraph ' + i),
  '\\input{part}',
  '\\end{document}',
].join('\r\n')

async function check(phone) {
  const page = await browser.newPage({
    ...(phone ? devices['Pixel 5'] : { viewport: { width: 1366, height: 820 } }),
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { value: 4 }))
  page.setDefaultTimeout(30000)
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host) {
      errors.push('Unexpected external request')
      return route.abort()
    }
    if (url.pathname.startsWith('/api/'))
      return route.fulfill({ json: { providers: [], sharing: false, status: 'disconnected' } })
    return route.continue()
  })
  const press = (key) => page.keyboard.press(key)
  const click = (name) => {
    const target = page.getByRole('button', { name, exact: true }).last()
    return phone ? target.tap() : target.click()
  }
  const source = page.locator('.cm-content')
  const end = async () => {
    await source.focus()
    await press('Control+End')
  }
  await page.goto(host, { timeout: 90000 })
  assert.deepEqual(errors, [])
  await click('Continue locally')
  await click('Import')
  const chooser = page.waitForEvent('filechooser')
  await click('Overleaf, Prism or Leafset ZIP')
  await (
    await chooser
  ).setFiles({
    name: 'tabs.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(pack({ 'main.tex': main, 'part.tex': 'Part' })),
  })
  await click('Open project')
  await end()
  await press('Control+s')
  await page.keyboard.insertText(' %sun')
  if (phone) {
    // Use a native selection on the touchscreen instead of a physical Shift key.
    await page.waitForFunction(() => document.querySelector('.cm-content').textContent.endsWith('%sun'))
    await source.evaluate(() => {
      for (let i = 0; i < 3; i++) getSelection().modify('extend', 'backward', 'character')
    })
  } else for (let i = 0; i < 3; i++) await press('Shift+ArrowLeft')
  await page.getByRole('button', { name: 'Edit selection' }).waitFor()
  await page.waitForFunction(() => document.querySelector('.cm-scroller').scrollTop > 1000)
  if (phone) await click('Toggle files')
  await click('part.tex')
  await end()
  await page.keyboard.insertText(' two')
  await click('main.tex')
  await page.getByRole('button', { name: 'Edit selection' }).waitFor()
  await page.waitForFunction(() => document.querySelector('.cm-scroller').scrollTop > 1000)
  await source.focus()
  await page.keyboard.insertText('sky')
  assert.match(await source.textContent(), /%sky$/)
  await click('Undo')
  assert.match(await source.textContent(), /%sun$/)
  await click('part.tex')
  await click('Undo')
  assert.equal(await source.textContent(), 'Part')
  await click('main.tex')
  await click('Redo')
  assert.match(await source.textContent(), /%sky$/)
  await click('part.tex')
  await click('Redo')
  assert.equal(await source.textContent(), 'Part two')

  if (!phone) {
    await click('Project settings')
    const download = page.waitForEvent('download')
    await click('Export source ZIP')
    const files = unpack(await readFile(await (await download).path()))
    assert.equal(files['main.tex'], main + ' %sky')
    assert.equal(files['part.tex'], 'Part two')
    await click('Close')
  }

  // A snapshot restored while a different tab is active invalidates old undo stacks.
  await click('History')
  await page.getByText('Saved checkpoint').first().click()
  await end()
  await click('Undo')
  assert.match(await source.textContent(), /\\end\{document\}$/)
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    page.viewportSize().width,
  )
  assert.deepEqual(errors, [])
  await page.close()
  console.log(phone ? 'Touch tabs passed.' : 'Desktop tabs passed.')
}

try {
  await check(false)
  await check(true)
  console.log('Desktop and touch tab selection, scrolling, independent undo/redo and restore passed.')
} finally {
  await browser.close()
}
