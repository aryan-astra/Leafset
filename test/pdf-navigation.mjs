import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/api/repository', (route) => route.fulfill({ status: 404 }))
  await page.goto('http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187) + '/?demo=editor')
  const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
  const input = page.getByLabel('Page number')
  const reading = async (n) => {
    await page
      .locator(`.page[data-n="${n}"] .textLayer`)
      .filter({ hasText: 'Section ' + n })
      .waitFor()
    await page.waitForFunction((n) => {
      const frame = document.querySelector('.pdfscroll').getBoundingClientRect()
      const target = document.querySelector(`.page[data-n="${n}"]`).getBoundingClientRect()
      return (
        document.querySelector('[aria-label="Page number"]').value === String(n) &&
        target.top < frame.bottom &&
        target.bottom > frame.top
      )
    }, n)
  }
  const jump = async (n) => {
    await input.fill(String(n))
    await input.press('Enter')
    await reading(n)
  }
  await page.locator('.cm-content').focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(
    '\\documentclass{article}\n\\begin{document}\n' +
      Array.from({ length: 128 }, (_, i) => 'Section ' + (i + 1)).join('\n\\newpage\n') +
      '\n\\end{document}',
  )
  await click('Build PDF')
  await input.waitFor({ timeout: 80000 })
  await jump(120)
  const reads = await page.locator('.pdfscroll').evaluate((el) => {
    // Count page geometry reads during exactly one scroll event, independent of machine speed.
    let count = 0
    const pages = Array.from(el.children)
    for (const page of pages) {
      const top = page.offsetTop
      Object.defineProperty(page, 'offsetTop', { configurable: true, get: () => (++count, top) })
    }
    el.dispatchEvent(new Event('scroll', { bubbles: true }))
    for (const page of pages) delete page.offsetTop
    return count
  })
  console.log('Page positions read per scroll near the end of 128 pages:', reads)
  assert.ok(reads > 0 && reads <= 8)
  await input.focus()
  await input.press('Backspace')
  assert.equal(await input.inputValue(), '')
  await input.press('Escape')
  assert.equal(await input.inputValue(), '120')
  await click('Zoom in')
  await reading(120)
  await page.setViewportSize({ width: 1056, height: 810 })
  await reading(120)
  await click('Back to projects')
  await page.reload()
  await input.waitFor()
  await page.setViewportSize({ width: 320, height: 844 })
  await click('PDF')
  await jump(64)
  await click('Next page')
  await reading(65)
  await click('Source')
  await click('PDF')
  await reading(65)
  await jump(128)
  assert.equal(await page.getByLabel('Next page').isDisabled(), true)
  await jump(1)
  const first = page.locator('.page[data-n="1"] .textLayer')
  await first.dblclick()
  await page.locator('.cm-content').focus()
  await page.keyboard.press('Control+End')
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp')
  await click('Find in PDF')
  await reading(126)
  await jump(1)
  await first.dblclick()
  await page.locator('.cm-content').focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText('\n% Changed after reopening')
  await click('PDF')
  await page.getByText('Out of date', { exact: true }).waitFor()
  await first.dblclick()
  assert.equal(
    await page.getByRole('button', { name: 'PDF', exact: true }).getAttribute('aria-pressed'),
    'true',
  )
  assert.deepEqual(errors, [])
  console.log('Long PDF navigation and mobile cached preview passed')
} finally {
  await browser.close()
}
