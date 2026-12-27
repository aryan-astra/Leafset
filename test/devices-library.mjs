import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const url = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 } })
  const errors = []
  context.on('page', (page) => page.on('pageerror', (error) => errors.push(error.message)))
  await context.route('**/*', (route) => {
    const request = new URL(route.request().url())
    if (request.origin !== url) return route.abort()
    if (request.pathname === '/blank') return route.fulfill({ contentType: 'text/html', body: '' })
    if (request.pathname.startsWith('/api/')) return route.fulfill({ json: { providers: [] } })
    return route.continue()
  })
  const other = await context.newPage()
  await other.goto(url + '/blank')
  const [first, second] = await other.evaluate(async () => {
    const { connectFolder } = await import('/src/libraryProfile.ts')
    const root = await navigator.storage.getDirectory()
    const first = await connectFolder(await root.getDirectoryHandle('First', { create: true }))
    const second = await connectFolder(await root.getDirectoryHandle('Second', { create: true }))
    localStorage.setItem('leafset.library', JSON.stringify(first))
    return [first, second]
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    sessionStorage.inside = 'yes'
    sessionStorage.openStorage = '1'
  })
  await page.goto(url)
  await page.getByText(/^Last synced /).waitFor()
  const key = 'leafset-sync:folder:' + first.account
  await other.evaluate((key) => {
    return new Promise((acquired) => {
      void navigator.locks.request(
        key,
        () =>
          new Promise((resolve) => {
            window.release = resolve
            acquired()
          }),
      )
    })
  }, key)
  await page.getByRole('button', { name: 'Disconnect and return to local' }).click()
  await other.waitForFunction(
    async (key) => (await navigator.locks.query()).pending.some((lock) => lock.name === key),
    key,
  )
  await other.evaluate((second) => {
    localStorage.setItem('leafset.library', JSON.stringify(second))
    window.release()
  }, second)
  await page.getByText(/Library changed in another tab/).waitFor()
  await page.setViewportSize({ width: 340, height: 700 })
  assert.ok(await page.locator('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await page.evaluate(async () => {
    const sync = await import('/src/deviceSync.ts')
    sync.setSyncInterval(60)
    sync.pauseSync(true)
    await sync.leaveLibrary()
  })
  const state = await other.evaluate(
    (key) => [
      JSON.parse(localStorage.getItem('leafset.library')),
      localStorage.getItem(key + '.paused'),
      localStorage.getItem(key + '.interval'),
    ],
    key,
  )
  assert.deepEqual(state, [second, null, null])
  assert.deepEqual(errors, [])
  console.log('A stale tab cannot disconnect a newly selected library or change its sync controls')
} finally {
  await browser.close()
}
