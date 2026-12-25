import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { dashboard } from '../scripts/insights.mjs'

const message = '<img src="https://example.test/image">\n' + 'x'.repeat(2900)
const email = 'reply@example.test'
const snapshot = {
  analytics: [
    { day: '2026-05-02', event: 'visit', reason: 'ok', count: 3 },
    { day: '2026-05-02', event: 'build', reason: 'syntax', count: 2 },
    { day: '2026-05-01', event: 'visit', reason: 'ok', count: 4 },
    { day: '2026-05-01', event: 'built', reason: 'ok', count: 5 },
  ],
  feedback: [
    { id: 2, time: '2026-05-02 01:00:00', kind: 'bug', message, email },
    { id: 1, time: '2026-05-01 00:00:00', kind: 'feedback', message: 'Test feedback', email: null },
  ],
  overview: [{ browsers_30d: 42 }],
  daily: [],
  usage: [],
  errors: [],
  reports: [],
  recent: [],
}
const { server, url } = await dashboard(async () => snapshot)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [1440, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 840 } })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === new URL(url).origin) return route.continue()
      errors.push('unexpected external request')
      return route.abort()
    })
    await page.goto(url)
    await page.locator('#status.good').waitFor()
    assert.equal(new URL(page.url()).hash, '')
    assert.deepEqual(await page.locator('#totals b').allTextContents(), ['7', '0', '5', '2'])
    assert.equal(await page.locator('#analytics tbody tr').count(), 2)
    await page.selectOption('#analyticsView', 'categories')
    assert.equal(await page.locator('#analytics tbody tr').count(), 4)
    assert.match(await page.locator('#analytics').innerText(), /syntax/)
    assert.equal(await page.locator('#feedback > details').count(), 2)
    assert.equal(await page.locator('#feedback p:visible').count(), 0)
    await page.selectOption('#feedbackKind', 'bug')
    assert.equal(await page.locator('#feedback > details').count(), 1)
    await page.locator('#feedback > details > summary').click()
    assert.equal(await page.locator('#feedback p:visible').textContent(), message)
    assert.equal(await page.locator('#feedback img, #feedback a').count(), 0)
    assert.equal(await page.getByText(email).isVisible(), false)
    await page.getByText('Reveal reply email').click()
    assert.ok(await page.getByText(email).isVisible())
    assert.ok(
      await page.evaluate(() =>
        [document.documentElement, document.querySelector('#feedback')].every(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      ),
    )
    await page.selectOption('#feedbackKind', 'contact')
    await page.getByText('No matching messages.').waitFor()
    await page.selectOption('#feedbackKind', '')
    assert.equal(await page.locator('#feedback p:visible').count(), 0)
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Private insights and feedback passed on desktop and narrow screens.')
} finally {
  await browser.close()
  server.close()
}
