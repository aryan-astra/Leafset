import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome' })
const base = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const names = ['Cosmos', 'Monochrome', 'Hanami', 'Aurora', 'Tidal', 'Ember']
const errors = []
try {
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: width > 600 ? 860 : 760 },
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    })
    page.setDefaultTimeout(10000)
    const button = (name) => page.getByRole('button', { name, exact: true })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/api/repository', (r) =>
      r.fulfill({ json: { slug: 'aryan-astra/Leafset', stars: width === 320 ? 12345 : 0 } }),
    )
    const shot = async (name) => {
      if (!process.env.LEAFSET_SHOTS) return
      await page.waitForTimeout(1750)
      await page.screenshot({ path: '.cache/leafset-' + name + '-' + width + '.png' })
    }
    const layout = async () => {
      const failures = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            'html,.welcome,.welcomeLinks,.themeGrid,.themeGrid button,.dialogBody,.library,.studio,.shelf,.tabs,.profileLine',
          ),
        )
          .filter((x) => x.scrollWidth > x.clientWidth + 1)
          .map((x) => [x.className, x.scrollWidth - x.clientWidth]),
      )
      assert.deepEqual(failures, [])
    }
    await page.goto(base + '/?demo=welcome')
    const repo = page.getByRole('link', { name: /Leafset on GitHub/ })
    await page.getByText(width === 320 ? '12,345' : '0', { exact: true }).waitFor()
    assert.equal(await repo.getAttribute('href'), 'https://github.com/aryan-astra/Leafset')
    assert.equal(await page.getByText('GitHub · Local').count(), 0)
    await page.locator('.donationSky').waitFor()
    const donate = page.getByRole('link', { name: 'Donate' })
    assert.equal(await donate.getAttribute('href'), 'https://buymeacoffee.com/ryanlovescaffeine')
    await layout()
    await button('Open developer preview').click()
    await button('Settings').click()
    await button('Theme').click()
    assert.equal(await page.locator('.themeGrid button').count(), 6)
    const colors = new Set()
    for (const name of names) {
      await button(name).click()
      assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
      colors.add(await page.locator('.library').evaluate((el) => getComputedStyle(el).backgroundColor))
      await layout()
    }
    assert.equal(colors.size, 6)
    await button('Hanami').click()
    await shot('theme')
    await button('Close').click()
    await shot('garden')
    await page.goto(base + '/?demo=editor')
    await page.locator('.cm-content').waitFor()
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'hanami')
    await layout()
    await shot('paper')
    await page.goto(base + '/?demo=welcome')
    await page.locator('.sky.lit').waitFor()
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'hanami')
    await layout()
    await shot('blossoms')
    console.log('Theme switching, repository, persistence, layout at ' + width + 'px passed')
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
