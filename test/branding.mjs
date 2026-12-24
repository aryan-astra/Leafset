import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome' })
const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 850 },
    reducedMotion: 'no-preference',
  })
  const failures = []
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') failures.push(m.text().slice(0, 180))
  })
  page.setDefaultTimeout(8000)
  let profile
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: { status: profile ? 'connected' : 'disconnected', sharing: false, avatarSeed: profile },
    }),
  )
  await page.goto(host)
  const mark = page.getByRole('img', { name: 'Leafset' })
  await mark.waitFor()
  const pen = page.locator('.pen')
  assert.equal(await mark.locator('mask').count(), 7)
  assert.ok((await pen.count()) > 7)
  await mark.evaluate((el) => {
    for (const a of el.getAnimations({ subtree: true })) {
      a.pause()
      a.currentTime = 0
    }
  })
  const setTime = (t) =>
    mark.evaluate((el, t) => {
      for (const a of el.getAnimations({ subtree: true })) a.currentTime = t
    }, t)
  const capture = (name) => page.screenshot({ path: '.cache/leafset-' + name + '.png' })
  const claude = page.getByRole('button', { name: /Use Claude API key/ })
  assert.equal(await claude.isEnabled(), true)
  assert.ok(
    await claude
      .locator('.claudeSymbol')
      .evaluate((el) => getComputedStyle(el).maskImage.includes('svg')),
  )
  assert.equal(await page.locator('link[rel=icon]').getAttribute('href'), 'data:,')
  assert.equal(await mark.locator('img').count(), 0)
  await setTime(609)
  assert.equal(await pen.last().evaluate((el) => getComputedStyle(el).opacity), '0')
  await mark.screenshot({ path: '.cache/leafset-mid.png' })
  await setTime(1850)
  await page.locator('.welcomeContent').evaluate((el) => el.getAnimations().forEach((a) => a.finish()))
  await page.locator('.sky.lit').waitFor()
  await page.locator('.sky').evaluate((el) => el.getAnimations().forEach((a) => a.finish()))
  await capture('welcome')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('.sky canvas')?.width === innerWidth)
  await capture('phone')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await mark.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await page.getByText('Continue locally').click()
  await page.getByRole('heading', { name: 'Start your first project' }).waitFor()
  assert.equal(await page.locator('.empty img, .leafset img').count(), 0)
  async function emptyNavigation() {
    const nav = page.getByRole('navigation', { name: 'Library' })
    const section = (name) => nav.getByRole('button', { name, exact: true })
    for (const name of ['Projects', 'Starred', 'Templates']) assert.ok(await section(name).isVisible())
    await section('Starred').click()
    await page.getByText('Star a project to keep it here.').waitFor()
    await section('Templates').click()
    await page.getByRole('heading', { name: 'Templates', exact: true }).waitFor()
    await section('Projects').click()
    await page.getByRole('heading', { name: 'Start your first project' }).waitFor()
  }
  await emptyNavigation()
  await capture('library-phone')
  await page.setViewportSize({ width: 1440, height: 850 })
  await emptyNavigation()
  await page.getByText('Nothing opened yet').waitFor()
  await capture('library')
  await page.getByRole('button', { name: 'Leafset' }).click()
  await mark.waitFor()
  assert.equal(await mark.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await mark.evaluate((el) => (el.style.fontSize = '240px'))
  await mark.screenshot({ path: '.cache/leafset-proof.png' })
  await page.getByText('Continue locally').click()
  await page.locator('.library').waitFor()
  const portrait = async (seed) => {
    profile = seed
    await page.reload()
    await page.locator('.identity').filter({ hasText: 'ChatGPT' }).waitFor({ state: 'attached' })
    return page.locator('.avatar').innerHTML()
  }
  const first = await portrait(42)
  assert.notEqual(first, await portrait(99181))
  assert.equal(first, await portrait(42))
  assert.deepEqual(failures, [])
  console.log(
    'Verified Claude, text-only Leafset, mobile, reduced motion and profile-specific portraits.',
  )
} finally {
  await browser.close()
}
