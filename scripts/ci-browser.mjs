import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { pack, unpack } from '../src/archive.ts'

const files = {
  'main.tex': String.raw`\documentclass{article}
\begin{document}
\input{chapters/body}
\end{document}`,
  'chapters/body.tex': 'Synthetic chapter',
  'figures/data.bin': new Uint8Array([255, 0, 3, 127]),
}
const server = await preview({
  configFile: false,
  build: { outDir: '.cache/checks' },
  preview: { host: '127.0.0.1', port: 0 },
})
const origin = new URL(server.resolvedUrls.local[0]).origin
const errors = []
const runtime = Promise.withResolvers()
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage({
    viewport: { width: 1366, height: 820 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin) {
      const path = url.pathname
      if (path === '/api/session')
        return route.fulfill({ json: { sharing: false, status: 'disconnected' } })
      if (path === '/api/storage/config') return route.fulfill({ json: { providers: [] } })
      if (path === '/api/repository') return route.fulfill({ json: { stars: 0 } })
      if (path.startsWith('/core/')) await runtime.promise
      if (!path.startsWith('/api/')) return route.continue()
    }
    errors.push('Unexpected request to ' + url.origin + url.pathname)
    return route.abort()
  })

  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const download = async (name) => {
    const [file] = await Promise.all([page.waitForEvent('download'), click(name)])
    return readFile(await file.path())
  }
  await page.goto(origin)
  await click('Continue locally')
  await click('Import')
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    click('Overleaf, Prism or Leafset ZIP'),
  ])
  await chooser.setFiles({
    name: 'synthetic.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(pack(files)),
  })
  await click('Open project')
  assert.equal(await page.getByRole('switch', { name: 'Auto' }).getAttribute('aria-checked'), 'false')

  // Hold the first runtime request until the edit lands, even on fast runners.
  await click('Build PDF')
  await page.getByRole('button', { name: 'Stop', exact: true }).waitFor()
  await page.locator('.cm-content').focus()
  await page.keyboard.press('Control+End')
  const edit = '\n% Edited while compiling'
  await page.keyboard.insertText(edit)
  await page.locator('.cm-content').filter({ hasText: 'Edited while compiling' }).waitFor()
  runtime.resolve()
  const problem = page.locator('.problem')
  await problem.waitFor({ timeout: 200000 })
  assert.match(await problem.innerText(), /Source changed during build/)
  assert.equal(await page.locator('.page canvas').count(), 0)
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      if (this.width === 240 && args[0] === 'image/webp') {
        window.coverAttempted = true
        throw Error('Synthetic cover encoding error')
      }
      return encode.apply(this, args)
    }
  })
  await click('Build')
  await page.locator('.page canvas').first().or(problem).waitFor({ timeout: 90000 })
  if (await problem.isVisible()) throw Error(await problem.innerText())
  await page.waitForFunction(() => window.coverAttempted)
  await page.locator('.textLayer').filter({ hasText: /Synthetic\s*chapter/ }).first().waitFor()
  const pdf = await download('Export PDF')
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  assert.match(pdf.subarray(-64).toString(), /%%EOF\s*$/)
  await click('Project settings')
  const expected = { ...files, 'main.tex': files['main.tex'] + edit }
  assert.deepEqual(unpack(await download('Export source ZIP')), expected)
  await click('Close')

  await click('Back to projects')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await page.locator('.openProject').click()
  const editor = page.locator('.cm-content')
  await editor.waitFor()
  assert.match(await editor.innerText(), /Edited while compiling/)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log('Passed stale build, PDF rendering and export, ZIP round trip and mobile reopen')
} catch (error) {
  if (errors.length) console.error(errors)
  throw error
} finally {
  runtime.resolve()
  await browser?.close()
  await server.close()
}
