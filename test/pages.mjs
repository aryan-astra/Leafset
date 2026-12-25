import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { valid } from '../functions/api/insights.js'
const host =
  process.env.LEAFSET_PAGES_TEST === 'production' ? 'https://leafset.pages.dev' : 'http://127.0.0.1:8791'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1366, height: 810 }, reducedMotion: 'reduce' })
const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
const posts = [],
  failures = [],
  external = [],
  seen = []
page.on('request', (r) => {
  const url = new URL(r.url())
  if (url.pathname === '/api/insights') posts.push(r.postDataJSON())
  if (url.protocol.startsWith('http') && url.origin !== host) external.push(url.hostname)
  if (url.pathname.startsWith('/core/')) seen.push(url.pathname)
})
page.on('response', (r) => {
  if (r.status() >= 400) failures.push([new URL(r.url()).pathname, r.status()])
})
page.on('pageerror', (e) => failures.push(e.message.slice(0, 120)))
page.setDefaultTimeout(18000)
const status = (event) =>
  page.waitForResponse(
    (r) => r.url() === host + '/api/insights' && r.request().postDataJSON().event === event,
    { timeout: event === 'built' ? 305000 : 18000 },
  )
async function checked(event, action) {
  const [response] = await Promise.all([status(event), action()])
  assert.equal(response.status(), 204, 'Report ' + event)
}
const panel = () => page.getByRole('button', { name: /^Diagnostics/ }).click()
try {
  for (const route of ['privacy', 'terms']) {
    await checked('visit', () => page.goto(host + '/' + route))
    await page.locator('article h1').waitFor()
    assert.ok(await page.locator('article').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  }
  await checked('visit', () => page.goto(host))
  await click('Continue locally')
  await page.getByRole('button', { name: 'Turn off analytics' }).waitFor()
  await page.setViewportSize({ width: 320, height: 720 })
  assert.ok(await page.locator('.metricNotice').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  assert.ok(
    await page
      .locator('.dropzone')
      .evaluate(
        (el) =>
          el.getBoundingClientRect().bottom <=
          document.querySelector('.metricNotice').getBoundingClientRect().top,
      ),
  )
  assert.deepEqual(posts, Array(3).fill({ event: 'visit', reason: 'ok' }))
  assert.equal(await page.evaluate(() => localStorage.getItem('leafset-insights-v1')), null)
  await click('Turn off analytics')
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).waitFor()
  await page.setViewportSize({ width: 1366, height: 810 })
  assert.equal(posts.length, 3)
  assert.equal(external.length, 0)
  await click('Settings')
  await panel()
  await checked('visit', () => page.getByLabel('Share usage analytics').check())
  assert.deepEqual(posts.at(-1), { event: 'visit', reason: 'ok' })
  await checked('active', () => page.getByLabel('Share optional diagnostics').check())
  await click('Close')
  await click('Blank document')
  await checked('project', () => click('Create project'))
  await page.locator('.cm-content').waitFor()
  assert.equal(seen.length, 0, 'TeX loads on demand')
  await checked('built', () => click('Build PDF'))
  await page.locator('.page canvas').first().waitFor()
  assert.ok(seen.length > 2)
  await checked('application', () =>
    page.evaluate(() =>
      window.dispatchEvent(
        new ErrorEvent('error', {
          error: new TypeError('Private sample must never leave this tab'),
          message: 'Private sample must never leave this tab',
        }),
      ),
    ),
  )
  assert(!JSON.stringify(posts).includes('Private sample'))
  assert(!JSON.stringify(posts).includes('.tex'))
  assert.equal(posts.at(-1).detail.count, 1)
  assert.ok(posts.at(-1).detail.bytes > 0)
  await click('Settings')
  await panel()
  await page.getByText('main.tex', { exact: false }).last().waitFor()
  await page.getByLabel('Include these names in one report').check()
  await checked('report', () => click('Send report'))
  assert.equal(posts.at(-1).detail.files[0].name, 'main.tex')
  await checked('forget', () => page.getByLabel('Share optional diagnostics').uncheck())
  assert.ok(await page.getByLabel('Share usage analytics').isChecked())
  assert.ok(posts.every(valid))
  assert.ok(
    external.every((v) => ['static.cloudflareinsights.com', 'cloudflareinsights.com'].includes(v)),
  )
  assert.deepEqual(failures, [])
  console.log(
    'Passed',
    host,
    posts.map((p) => p.event),
    seen.length,
    'runtime requests',
    external,
  )
} catch (e) {
  console.error(
    failures,
    posts.map((p) => p.event),
    seen.length,
    (await page.locator('body').innerText()).slice(-390),
  )
  await page.screenshot({ path: '.cache/pages-failure.png' })
  throw e
} finally {
  await browser.close()
}
