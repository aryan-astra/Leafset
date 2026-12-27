import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { unpack } from '../src/archive.ts'

const url = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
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
  const [first, second, selected] = await other.evaluate(async () => {
    const { connectFolder } = await import('/src/libraryProfile.ts')
    const { project } = await import('/src/project.ts')
    const { persistMany } = await import('/src/storage.ts')
    const p = project('Selected', { 'main.tex': 'A' }, 'main.tex')
    await persistMany([p, project('Unselected', { 'main.tex': 'B' }, 'main.tex')])
    localStorage.setItem('star:' + p.id, '1')
    const root = await navigator.storage.getDirectory()
    const first = await connectFolder(await root.getDirectoryHandle('First', { create: true }))
    const second = await connectFolder(await root.getDirectoryHandle('Second', { create: true }))
    localStorage.setItem('leafset.library', JSON.stringify(first))
    return [first, second, p.id]
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    sessionStorage.inside = 'yes'
    sessionStorage.openStorage = '1'
  })
  await page.goto(url)
  await page.getByText(/^Last synced /).waitFor()
  const copied = await page.evaluate(async (selected) => {
    const { copyLocal } = await import('/src/deviceSync.ts')
    const { library } = await import('/src/storage.ts')
    await copyLocal([selected, crypto.randomUUID()]).catch(() => {})
    const partial = (await library()).length
    await copyLocal([selected, selected])
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('First')
    const sync = await folder.getDirectoryHandle('Leafset')
    const zips = []
    for await (const file of sync.values())
      if (file.name.endsWith('.zip')) zips.push(Array.from(await (await file.getFile()).bytes()))
    return { partial, zips, originals: (await library(true)).length }
  }, selected)
  assert.equal(copied.partial, 0)
  assert.equal(copied.originals, 2)
  assert.equal(copied.zips.length, 1)
  const files = unpack(Uint8Array.from(copied.zips[0]))
  assert.equal(files['main.tex'], 'A')
  const manifest = JSON.parse(files['Leafset-sync.txt'])
  assert.equal(manifest.starred, true)
  assert.notEqual(manifest.id, selected)
  const key = 'leafset-sync:folder:' + first.account
  const tryWhileBusy = async () => {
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
    await page.getByText(/Another tab is syncing this library/).waitFor()
    assert.equal(
      await other.evaluate(
        async (key) => (await navigator.locks.query()).pending.some((lock) => lock.name === key),
        key,
      ),
      false,
    )
  }
  // No earlier click can authorize disconnecting once another tab releases the lock.
  await tryWhileBusy()
  await other.evaluate(() => window.release())
  assert.deepEqual(await other.evaluate(() => JSON.parse(localStorage['leafset.library'])), first)
  await tryWhileBusy()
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
