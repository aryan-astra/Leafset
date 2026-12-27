// Exercise the shared UI in a disposable browser profile. Only the Android picker and file transport
// are mocked. The server does not watch files, and all external browser requests are blocked.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { decodeSync } from '../src/syncArchive.ts'

const server = await createServer({
  envDir: false,
  define: { 'import.meta.env.VITE_LEAFSET_APP': JSON.stringify('android') },
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser
try {
  await server.listen()
  const origin = new URL(server.resolvedUrls.local[0]).origin
  browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
  const page = await browser.newPage({
    viewport: { width: 340, height: 720 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname.startsWith('/api/storage/')) errors.push('Unexpected provider request')
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404 })
    return route.continue()
  })
  await page.addInitScript(() => {
    sessionStorage.inside = 'yes'
    sessionStorage.openStorage = '1'
    sessionStorage.testAccount ||= crypto.randomUUID()
    let stage
    window.LeafsetFolder = {
      postMessage(message) {
        const result = (() => {
          if (message instanceof ArrayBuffer) {
            stage.bytes.push(...new Uint8Array(message))
            return {}
          }
          const { op, account, name } = JSON.parse(message)
          if (op === 'choose') {
            if (!sessionStorage.allowPicker) return { cancelled: true }
            if (account && account !== sessionStorage.testAccount) return { error: 'Wrong folder' }
            delete sessionStorage.revoked
            return { account: sessionStorage.testAccount }
          }
          if (op === 'disconnect') {
            sessionStorage.released = account
            return {}
          }
          if (sessionStorage.revoked) return { error: 'Simulated grant loss' }
          const files = JSON.parse(sessionStorage.files || '{}')
          if (op === 'list')
            return { files: Object.entries(files).map(([name, bytes]) => [name, bytes.length]) }
          if (op === 'stage') stage = { name, bytes: [] }
          if (op === 'commit') {
            files[stage.name] = stage.bytes
            sessionStorage.files = JSON.stringify(files)
            stage = undefined
          }
          return {}
        })()
        queueMicrotask(() => this.onmessage({ data: JSON.stringify(result) }))
      },
    }
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const fits = async () => {
    assert.ok(await page.locator('dialog[open]').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  }
  await page.goto(origin)
  const choose = button('Choose a sync folder')
  await choose.waitFor()
  await fits()
  assert.equal(await page.locator('.manualBackup,.storageServices').count(), 0)
  await choose.click()
  await page.waitForFunction(() => !document.querySelector('dialog .primary').disabled)
  assert.equal(await page.evaluate(() => localStorage.getItem('leafset.library')), null)
  await page.evaluate(async () => {
    const { project } = await import('/src/project.ts')
    const { persist } = await import('/src/storage.ts')
    await persist(project('Synthetic report', { 'main.tex': 'Local draft' }, 'main.tex'))
    sessionStorage.allowPicker = 'yes'
  })
  await choose.click()
  const synced = page.getByText(/^Last synced /)
  await synced.waitFor()
  await fits()
  const files = () => page.evaluate(() => JSON.parse(sessionStorage.files))
  assert.ok(Object.keys(await files()).every((name) => name.endsWith('.json')))
  await page.getByText('Copy local projects here').click()
  await page.getByRole('checkbox', { name: 'Synthetic report' }).check()
  await button('Copy selected 1').click()
  await page.getByText('Copied to this library.').waitFor()
  const [[name, bytes]] = Object.entries(await files()).filter(([name]) => name.endsWith('.zip'))
  const [, id, parent, version] = /^ls2-(.{36})-(.{32})-(.{32})\.zip$/.exec(name)
  const { project } = await decodeSync(new Uint8Array(bytes), id, parent, version)
  assert.equal(project.files['main.tex'], 'Local draft')
  await page.evaluate(() => {
    sessionStorage.revoked = 'yes'
  })
  await button('Sync now').click()
  await page.getByText('Simulated grant loss').waitFor()
  await button('Reconnect Synced folder').click()
  await synced.waitFor()
  await fits()
  await page.setViewportSize({ width: 1280, height: 800 })
  await fits()
  await button('Disconnect and return to local').click()
  await choose.waitFor()
  assert.ok(await page.evaluate(() => sessionStorage.released === sessionStorage.testAccount))
  assert.equal(await page.evaluate(() => localStorage.getItem('leafset.library')), null)
  const originals = await page.evaluate(async () => (await import('/src/storage.ts')).library())
  assert.equal(originals.length, 1)
  assert.notEqual(originals[0].id, id)
  assert.equal(originals[0].files['main.tex'], 'Local draft')
  assert.deepEqual(errors, [])
  console.log('Android folder chooser, opt-in ZIP, grant loss, reconnect and disconnect passed.')
} finally {
  await browser?.close()
  await server.close()
}
