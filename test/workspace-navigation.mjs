import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const button = (name) => page.getByRole('button', { name, exact: true }).last()
const click = (name) => button(name).click()
const source = page.locator('.cm-content')

try {
  await page.routeWebSocket('**/*', () => {})
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host) return route.abort()
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} })
    return route.continue()
  })
  await page.goto(host, { timeout: 90000 })
  await click('Continue locally')
  await click('Blank document')
  await click('Create project')
  await source.focus()
  await page.keyboard.press('Control+Home')
  await page.keyboard.insertText('% Draft note\n')
  await click('New file')
  await page.getByLabel('Name', { exact: true }).fill('section.tex')
  await click('Create file')
  await source.focus()
  await page.keyboard.insertText('Section one')
  await click('main.tex')

  await page.setViewportSize({ width: 320, height: 700 })
  await click('Chat')
  await click('New conversation')
  await click('Source')
  await click('Undo')
  assert.doesNotMatch(await source.innerText(), /Draft note/)
  await click('Redo')
  assert.match(await source.innerText(), /Draft note/)
  await click('section.tex')
  assert.equal(await source.innerText(), 'Section one')
  await click('Undo')
  assert.equal((await source.innerText()).trim(), '')
  await click('Redo')
  assert.equal(await source.innerText(), 'Section one')
  await source.focus()
  for (const key of ['k', 'Enter', 's']) {
    const ignored = await page.evaluate((key) => {
      const event = new KeyboardEvent('keydown', {
        key,
        ctrlKey: true,
        isComposing: true,
        cancelable: true,
      })
      return window.dispatchEvent(event)
    }, key)
    assert.ok(ignored)
  }
  assert.equal(await button('Source').getAttribute('aria-pressed'), 'true')
  await click('History')
  assert.equal(await page.getByText('Saved checkpoint').count(), 0)
  await click('Close')
  await click('Toggle files')
  assert.ok(await page.locator('aside').evaluate((el) => el.contains(document.activeElement)))
  assert.equal(await page.getByRole('region', { name: 'Source editor' }).count(), 0)
  await page.keyboard.press('Escape')
  assert.ok(await button('Toggle files').evaluate((el) => document.activeElement === el))
  await page.setViewportSize({ width: 900, height: 720 })
  await click('Expand preview')
  await click('Toggle files')
  await button('New file').waitFor()
  await click('Close files')
  await source.waitFor()
  assert.deepEqual(errors, [])
  console.log('Per-file mobile undo and redo, chat navigation and composition shortcuts passed')
} finally {
  await browser.close()
}
