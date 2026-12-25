import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const hosted of [true, false]) {
    const server = await createServer({
      configFile: false,
      cacheDir: '.cache/vite-feedback-test',
      define: { 'import.meta.env.VITE_LEAFSET_HOSTED': JSON.stringify(String(hosted)) },
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    })
    try {
      await server.listen()
      const host = new URL(server.resolvedUrls.local[0]).origin
      const width = hosted ? 1440 : 320
      const page = await browser.newPage({
        viewport: { width, height: hosted ? 860 : 640 },
        reducedMotion: 'reduce',
      })
      page.setDefaultTimeout(10000)
      const requests = []
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      let result = { json: { ok: true } }
      await page.route('**/*', async (route) => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== host) return route.abort()
        if (url.pathname === '/api/feedback') {
          requests.push(request)
          return route.fulfill(await result)
        }
        if (url.pathname.startsWith('/api/'))
          return route.fulfill({ json: { providers: [], stars: 1, status: 'disconnected' } })
        return route.continue()
      })
      await page.addInitScript(() => {
        sessionStorage.inside = '1'
        localStorage.setItem('leafset-insights-v1', 'off')
        document.cookie = 'synthetic=test'
      })
      const button = (name) => page.getByRole('button', { name, exact: true })
      const open = async () => {
        await button('Settings').click()
        await button('Feedback').click()
        await page.getByRole('dialog', { name: 'Feedback' }).waitFor()
      }
      const message = page.getByRole('textbox', { name: 'Message' })
      const email = page.getByRole('textbox', { name: /Reply email/ })
      const send = button('Send to Leafset')
      await page.goto(host)
      await open()
      assert.ok(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
      assert.equal(await email.inputValue(), '')
      await message.fill('  ')
      assert.ok(await send.isDisabled())
      await message.fill('  Synthetic note  ')
      await email.fill('invalid')
      await send.click()
      assert.equal(requests.length, 0)
      await email.fill('')
      if (process.env.LEAFSET_SHOTS) await page.screenshot({ path: '.cache/feedback-' + width + '.png' })
      await send.click()
      await page.getByText(/Message sent/).waitFor()
      assert.equal(requests.length, 1)
      const first = requests[0]
      assert.equal(first.method(), 'POST')
      const headers = await first.allHeaders()
      assert.equal(headers['x-leafset'], 'feedback')
      assert.equal(headers.origin, host)
      assert.equal(headers.cookie, hosted ? undefined : 'synthetic=test')
      assert.deepEqual(first.postDataJSON(), { kind: 'feedback', message: 'Synthetic note' })
      assert.equal(await message.inputValue(), '')
      await page.getByRole('radio', { name: 'Bug report' }).check()
      await message.fill('Synthetic issue')
      await email.fill('sender@example.test')
      await page.context().setOffline(true)
      await send.click()
      await page.getByText(/offline\. Reconnect/).waitFor()
      await page.context().setOffline(false)
      assert.equal(requests.length, 1)
      const pending = Promise.withResolvers()
      result = pending.promise
      await send.click()
      assert.ok(await button('Sending…').isDisabled())
      await button('Close').click()
      await open()
      assert.ok(await button('Sending…').isDisabled())
      pending.resolve({ status: 429, json: {} })
      await page.getByText(/Too many messages/).waitFor()
      assert.equal(requests.length, 2)
      assert.deepEqual(requests[1].postDataJSON(), {
        kind: 'bug',
        message: 'Synthetic issue',
        email: 'sender@example.test',
      })
      result = { json: { ok: false } }
      await send.click()
      await page.getByText(/confirm delivery/).waitFor()
      assert.equal(await message.inputValue(), 'Synthetic issue')
      assert.equal(await email.inputValue(), 'sender@example.test')
      await page.getByRole('radio', { name: 'Contact' }).check()
      result = { json: { ok: true } }
      await send.click()
      await page.getByText(/Message sent/).waitFor()
      assert.equal(requests.at(-1).postDataJSON().kind, 'contact')
      assert.equal(await email.inputValue(), '')
      if (!hosted) {
        await page.goto(host + '/?demo=library')
        await open()
        await message.fill('Preview')
        assert.ok(await send.isDisabled())
        await page.getByText(/Sending is off/).waitFor()
      }
      assert.equal(requests.length, 4)
      assert.deepEqual(errors, [])
      await page.close()
    } finally {
      await server.close()
    }
  }
} finally {
  await browser.close()
}
