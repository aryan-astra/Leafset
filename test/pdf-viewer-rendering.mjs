import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 780 },
    deviceScaleFactor: 3,
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host) return route.abort()
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404 })
    return route.continue()
  })
  // Print synthetic pages, including a long strip that can exceed canvas dimension
  // limits even when the backing store is within the pixel budget.
  await page.setContent(`<style>
    @page { size: 612pt 792pt; margin: 0 }
    @page strip { size: 72pt 1800pt; margin: 0 }
    body {margin:0}
    article {break-before:page; font:10pt serif}
    article:nth-child(8) {page:strip}
  </style>${Array.from({ length: 12 }, (_, i) => '<article>Sheet ' + (i + 1) + '</article>').join('')}`)
  const buffer = await page.pdf({ preferCSSPageSize: true })
  assert.equal(buffer.subarray(0, 5).toString(), '%PDF-')
  await page.goto(host)
  const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
  await click('Continue locally')
  await click('Import')
  const choosing = page.waitForEvent('filechooser')
  await click('PDF as a reference')
  await (await choosing).setFiles({ name: 'sheets.pdf', mimeType: 'application/pdf', buffer })
  await click('Open project')
  const input = page.getByLabel('Page number')
  const sheet = (n) => page.locator(`.page[data-n="${n}"]`)
  const jump = async (n) => {
    await input.fill(String(n))
    await input.press('Enter')
    await sheet(n)
      .locator('.textLayer')
      .filter({ hasText: 'Sheet ' + n })
      .waitFor()
  }
  await sheet(1).locator('canvas').waitFor()
  const first = await sheet(1).locator('canvas').elementHandle()
  await jump(8)
  await sheet(1).locator('canvas').waitFor({ state: 'detached' })
  const released = await first.evaluate((canvas) => canvas.width * canvas.height)
  const [width, height] = await sheet(8)
    .locator('canvas')
    .evaluate((canvas) => [canvas.width, canvas.height])
  console.log('Offscreen pixels retained', released, 'strip canvas', width, height)
  assert.equal(released, 0)
  assert.ok(width > 0 && height > 0 && width * height <= 8_000_000 && Math.max(width, height) <= 8192)
  await jump(1)
  assert.ok(
    await sheet(1)
      .locator('canvas')
      .evaluate((canvas) => canvas.width > canvas.clientWidth),
  )
  assert.deepEqual(errors, [])
  console.log('High DPI PDF reference rendering passed')
} finally {
  await browser.close()
}
