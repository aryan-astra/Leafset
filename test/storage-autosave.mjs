import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', { value: 2 })
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'projects' && window.full)
        throw new DOMException('Test quota', 'QuotaExceededError')
      return put.apply(this, args)
    }
  })
  await page.clock.install({ time: new Date('2026-01-01T12:00Z') })
  page.setDefaultNavigationTimeout(120000)
  await page.goto(host + '/?demo=editor', { waitUntil: 'domcontentloaded' })
  const editor = page.locator('.cm-content').first()
  await editor.waitFor()
  await page.clock.pauseAt(new Date('2026-01-01T12:10Z'))
  await page.evaluate(async () => {
    window.store = await import('/src/storage.ts')
    window.projectID = (await window.store.library()).find((p) => p.files['methods.tex']).id
  })
  const saved = () =>
    page.evaluate(async () => {
      const p = await window.store.storedProject(window.projectID)
      return p.files[p.main]
    })
  const flush = () => page.evaluate(() => window.flushLeafsetProjects())
  await page.context().setOffline(true)
  await editor.focus()
  await page.keyboard.press('Control+Home')
  for (const c of '%abcdefgh') {
    await page.keyboard.insertText(c)
    await page.clock.fastForward(250)
  }
  assert.match(await saved(), /^%abcdef/)
  await page.keyboard.insertText(' exit')
  assert.equal(await flush(), true)
  assert.match(await saved(), /^%abcdefgh exit/)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.keyboard.insertText(' hidden')
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  assert.match(await saved(), /^%abcdefgh exit hidden/)
  await page.evaluate(() => {
    window.full = true
  })
  await page.keyboard.insertText(' retained')
  assert.equal(await flush(), false)
  assert.doesNotMatch(await saved(), /retained/)
  const warning = page.locator('.unsaved')
  await warning.filter({ hasText: 'Storage is full' }).waitFor()
  const zip = page.waitForEvent('download')
  await warning.getByRole('button', { name: 'Save ZIP' }).click()
  const files = unzipSync(new Uint8Array(await readFile(await (await zip).path())))
  assert.match(new TextDecoder().decode(files['main.tex']), /^%abcdefgh exit hidden retained/)
  await page.evaluate(() => {
    window.full = false
  })
  assert.equal(await flush(), true)
  await warning.waitFor({ state: 'hidden' })
  assert.match(await saved(), /^%abcdefgh exit hidden retained/)
  await page.context().setOffline(false)
  // Let React finish mounting the lazy editor after navigation.
  await page.clock.resume()
  await page.reload()
  await editor.waitFor()
  assert.match(await editor.innerText(), /^%abcdefgh exit hidden retained/)
  assert.deepEqual(errors, [])
  console.log('Offline typing, exit and pagehide flush, narrow quota warning, ZIP and retry passed')
} finally {
  await browser.close()
}
