import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { valid } from '../functions/api/insights.js'

// Only the loopback test server is reachable. No beacon or D1 connection is needed.
const server = await createServer({
  configFile: false,
  cacheDir: '.cache/vite-analytics-test',
  define: { 'import.meta.env.VITE_LEAFSET_HOSTED': '"true"' },
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
const browser = await chromium.launch({ channel: 'chrome' })
try {
  await server.listen()
  const host = new URL(server.resolvedUrls.local[0]).origin
  const id = crypto.randomUUID()
  for (const [width, preference, signal] of [
    [320],
    [1440],
    [320, 'off'],
    [1440, id, 'doNotTrack'],
    [320, undefined, 'globalPrivacyControl'],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 720 }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(10000)
    const requests = []
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin !== host) return route.abort()
      if (url.pathname === '/api/insights') {
        requests.push(req)
        return route.fulfill({ status: 204 })
      }
      if (url.pathname.startsWith('/api/'))
        return route.fulfill({ json: { providers: [], stars: 1, status: 'disconnected' } })
      return route.continue()
    })
    await page.addInitScript(
      ({ preference, signal }) => {
        sessionStorage.inside = '1'
        document.cookie = 'synthetic=test'
        if (preference && !sessionStorage.initialized)
          localStorage.setItem('leafset-insights-v1', preference)
        sessionStorage.initialized = '1'
        if (signal)
          Object.defineProperty(navigator, signal, { value: signal === 'doNotTrack' ? '1' : true })
      },
      { preference, signal },
    )
    const settings = page.getByRole('button', { name: 'Settings', exact: true })
    const notice = page.locator('.metricNotice')
    const analytics = page.getByLabel('Share usage analytics')
    const diagnostics = page.getByLabel('Share optional diagnostics')
    const change = async (event, action) => {
      const [response] = await Promise.all([
        page.waitForResponse(
          (r) => r.url() === host + '/api/insights' && r.request().postDataJSON().event === event,
        ),
        action(),
      ])
      return response.request().postDataJSON()
    }
    await page.goto(host + '/?test=private#private')
    await settings.waitFor()
    const blocked = !!(signal || preference)
    if (blocked) {
      assert.equal(requests.length, 0)
      assert.equal(await notice.count(), 0)
    } else {
      await notice.waitFor()
      assert.ok(await notice.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
      assert.deepEqual(
        requests.map((r) => r.postDataJSON()),
        [{ event: 'visit', reason: 'ok' }],
      )
      const headers = await requests[0].allHeaders()
      assert.equal(headers.origin, host)
      assert.equal(headers.referer, undefined)
      assert.equal(headers.cookie, undefined)
      assert.equal(await page.evaluate(() => localStorage.getItem('leafset-insights-v1')), null)
      const failure = await change('build', () =>
        page.evaluate(async () => {
          const { record } = await import('/src/diagnostics.ts')
          record('build', 'private.tex syntaxerror', 234, {
            get files() {
              throw Error('Should not read files')
            },
          })
        }),
      )
      assert.deepEqual(failure, { event: 'build', reason: 'syntax' })
      if (width === 320) {
        await page.evaluate(() => {
          const write = Storage.prototype.setItem
          Storage.prototype.setItem = function (key, value) {
            if (key === 'leafset-insights-v1') throw Error('Storage full')
            write.call(this, key, value)
          }
        })
        await notice.getByText('Turn off analytics').click()
        await page.getByText(/Analytics paused/).waitFor()
        await page.evaluate(async () => (await import('/src/diagnostics.ts')).record('project'))
      } else {
        await notice.getByText('Dismiss').click()
        await notice.waitFor({ state: 'hidden' })
      }
      assert.equal(requests.length, 2)
    }
    await settings.click()
    await page.getByRole('button', { name: /^Diagnostics/ }).click()
    await analytics.waitFor()
    const paused = !blocked && width === 320
    assert.equal(await analytics.isChecked(), !blocked && !paused)
    assert.equal(await analytics.isDisabled(), !!signal)
    assert.equal(await diagnostics.isChecked(), false)
    assert.equal(await diagnostics.isDisabled(), blocked || paused)
    assert.ok(await page.locator('.metricPanel').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    if (!blocked && !paused) {
      const active = await change('active', () => diagnostics.check())
      assert.match(active.id, /^[a-f0-9-]{36}$/)
      assert.deepEqual(await change('forget', () => analytics.uncheck()), {
        event: 'forget',
        id: active.id,
      })
      await page.reload()
      await settings.waitFor()
      assert.equal(requests.length, 4)
      assert.equal(await notice.count(), 0)
    } else if (preference === id) {
      const forgotten = await change('forget', () => page.getByText('Remove stored reports').click())
      assert.deepEqual(forgotten, { event: 'forget', id })
    }
    assert.ok(requests.every((r) => valid(r.postDataJSON())))
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Hosted analytics defaults, privacy controls and opt-outs passed.')
} finally {
  await browser.close()
  await server.close()
}
