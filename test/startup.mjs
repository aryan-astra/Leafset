import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(7500)
  page.setDefaultNavigationTimeout(90000)
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host) return route.abort()
    if (url.pathname === '/api/repository') return route.fulfill({ status: 404 })
    if (url.pathname === '/api/storage/config') return route.fulfill({ json: { providers: [] } })
    if (url.pathname === '/api/session')
      return route.fulfill({ json: { status: 'disconnected', sharing: false } })
    return route.continue()
  })
  await page.addInitScript(() => {
    window.libraryReads = { catalog: 0, projects: 0 }
    const getAll = IDBObjectStore.prototype.getAll
    IDBObjectStore.prototype.getAll = function (...args) {
      if (this.name === 'catalog' || this.name === 'projects') window.libraryReads[this.name]++
      return getAll.apply(this, args)
    }
  })
  const reads = () => page.evaluate(() => window.libraryReads)
  const enter = () => page.getByRole('button', { name: 'Continue locally' }).click()
  const check = async (count) => {
    if (count) await page.waitForFunction((n) => window.libraryReads.catalog >= n, count)
    // Allow the debounced restore handler to run as well.
    await page.waitForTimeout(250)
    assert.deepEqual(await reads(), { catalog: count, projects: 0 })
  }
  await page.goto(host)
  await page.locator('.welcome').waitFor()
  await check(0)
  await enter()
  await page.locator('.library').waitFor()
  await check(1)
  await page.reload()
  await page.locator('.library').waitFor()
  await check(1)
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  )
  await check(2)
  console.log(
    'Entry, reload and cached restore each read the catalog once without scanning source files.',
  )
} finally {
  await browser.close()
}
