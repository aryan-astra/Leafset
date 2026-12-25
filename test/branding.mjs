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
      json: {
        status: profile ? 'connected' : 'disconnected',
        sharing: false,
        avatarSeed: profile,
        identity: profile === 42 ? { name: 'Tess Example', email: 'tess@example.test' } : undefined,
      },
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
  for (const [rel, path, type] of [
    ['icon', '/favicon.ico', 'image/x-icon'],
    ['icon', '/favicon.svg', 'image/svg+xml'],
    ['apple-touch-icon', '/apple-touch-icon.png', 'image/png'],
  ]) {
    assert.equal(await page.locator(`link[rel="${rel}"][href="${path}"]`).count(), 1)
    const icon = await page.request.get(host + path)
    assert.ok(icon.ok())
    assert.equal(icon.headers()['content-type'], type)
  }
  const preview = await page.locator('meta[property="og:image"]').getAttribute('content')
  assert.equal(preview, 'https://leafset.pages.dev/leafset-social.jpg')
  assert.equal(await page.locator('meta[name="twitter:image"]').getAttribute('content'), preview)
  const dimensions = await page.evaluate(async (path) => {
    const image = new Image()
    image.src = path
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  }, new URL(preview).pathname)
  assert.deepEqual(dimensions, [1200, 630])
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
    const toolbar = page.locator('.libraryTools')
    const action = (name) => toolbar.getByRole('button', { name, exact: true })
    for (const name of ['Import', 'New project', 'List', 'Gallery']) await action(name).waitFor()
    await toolbar.getByLabel('Sort projects').selectOption('Name')
    await action('Gallery').click()
    assert.equal(await action('Gallery').getAttribute('aria-pressed'), 'true')
    await action('List').click()
    await toolbar.getByLabel('Find a project').fill('no matching projects')
    await page.getByRole('button', { name: 'Clear search' }).click()
    await page.getByRole('heading', { name: 'Start your first project' }).waitFor()
    for (const name of ['Import', 'New project']) {
      await action(name).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
    }
    if (page.viewportSize().width > 850) {
      assert.ok(
        await page
          .locator('.library header')
          .evaluate(
            (el) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1,
          ),
        'Account artwork should not add sidebar scrollbars',
      )
    }
    for (const name of ['Projects', 'Starred', 'Templates']) assert.ok(await section(name).isVisible())
    await section('Starred').click()
    await page.getByText('Star a project to keep it here.').waitFor()
    await section('Templates').click()
    await page.getByRole('heading', { name: 'Templates', exact: true }).waitFor()
    for (const name of ['Import', 'New project']) await action(name).waitFor()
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
  assert.equal(await page.locator('.guest .lastEntry').innerText(), 'Last used')
  await page.reload()
  await page.locator('.guest .lastEntry').waitFor()
  await page.getByRole('button', { name: 'Use Claude API key' }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  assert.equal(await page.locator('.guest .lastEntry').count(), 1)
  const lastEntry = page.getByRole('button', { name: 'Continue locally', exact: true })
  assert.equal(await lastEntry.getAttribute('aria-description'), 'Last used')
  await page.setViewportSize({ width: 320, height: 640 })
  const badge = await lastEntry.locator('.lastEntry').boundingBox()
  const arrow = await lastEntry.locator('svg').boundingBox()
  assert.ok(badge.x > arrow.x + arrow.width && badge.x + badge.width <= 320)
  await page.setViewportSize({ width: 1440, height: 850 })
  assert.equal(await mark.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await mark.evaluate((el) => (el.style.fontSize = '240px'))
  await mark.screenshot({ path: '.cache/leafset-proof.png' })
  await page.getByText('Continue locally').click()
  await page.locator('.library').waitFor()
  const portrait = async (seed) => {
    profile = seed
    await page.reload()
    await page
      .locator('.identity')
      .filter({ hasText: seed === 42 ? 'Tess Example' : 'My account' })
      .waitFor({ state: 'attached' })
    return page.locator('.avatar').innerHTML()
  }
  const first = await portrait(42)
  assert.match(await page.locator('.identity').first().innerText(), /tess@example.test/)
  assert.ok(await page.evaluate(() => !JSON.stringify(localStorage).includes('tess@example.test')))
  assert.notEqual(first, await portrait(99181))
  assert.equal(first, await portrait(42))
  assert.deepEqual(failures, [])
  console.log(
    'Verified Claude, text-only Leafset, mobile, reduced motion and profile-specific portraits.',
  )
} finally {
  await browser.close()
}
