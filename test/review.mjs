import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(15000)
const button = (name) => page.getByRole('button', { name, exact: true }).last()
const click = (name) => button(name).click()
const text = page.locator('.textLayer').first()
const label = page.locator('.result')
const calls = []
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
async function download(name) {
  const event = page.waitForEvent('download')
  await click(name)
  const file = await event
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) }
}
async function source() {
  await click('Project settings')
  const zip = await download('Export source ZIP')
  await click('Close')
  return strFromU8(unzipSync(zip.bytes)['main.tex'])
}
async function request() {
  await page.getByLabel('Message Leafset').fill('Update title and introduction.')
  await click('Send message')
  await page.locator('.proposal').waitFor({ timeout: 90000 })
}
async function rendered(phrase) {
  await text.filter({ hasText: phrase }).waitFor({ timeout: 90000 })
}
try {
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url())
    if (u.origin !== host) return route.abort()
    const json = (body) => route.fulfill({ json: body })
    if (u.pathname === '/api/session') return json({ status: 'connected', sharing: true })
    if (u.pathname === '/api/models')
      return json({ models: [{ slug: 'editor', displayName: 'Test editor' }] })
    if (u.pathname === '/api/edit') {
      calls.push(route.request().postDataJSON())
      return json({
        text: JSON.stringify({
          note: 'Revised the title and introduction.',
          edits: [
            { before: 'Untitled document', after: 'Sampling at Noon' },
            { before: 'Start writing here.', after: 'A single reading misses the afternoon peak.' },
          ],
        }),
      })
    }
    if (u.pathname.startsWith('/api/')) return json({})
    return route.continue()
  })
  await page.goto(host)
  await click('Continue locally')
  await click('Blank document')
  await click('Create project')
  await page.locator('.cm-content').waitFor()
  const draft = page.getByLabel('Message Leafset')
  await draft.fill('Keep this draft local.')
  await draft.press('Control+Enter')
  await rendered('Untitled document')
  await draft.press('Meta+Enter')
  await draft.press('Shift+Enter')
  await draft.press('Alt+Enter')
  await page.waitForTimeout(200)
  assert.equal(calls.length, 0)
  assert.equal((await draft.inputValue()).trim(), 'Keep this draft local.')
  assert.match(await draft.inputValue(), /\n/)
  const original = await source()
  const originalPdf = await download('Export PDF')
  await page.getByLabel('Editing mode').selectOption('Manual')
  await request()
  assert.equal(await page.locator('.inlineChoices').count(), 2)
  assert.equal(await page.locator('.assistant .proposal').count(), 0)
  assert.ok(await button('Keep all').isEnabled())
  assert.doesNotMatch(await label.innerText(), /Preview of edit/)
  await rendered('Untitled document')
  await click('Keep change 1')
  assert.equal(await button('Keep change 1').count(), 0)
  const activeChange = page.locator('.inlineChoices[aria-current]')
  assert.equal(await activeChange.getAttribute('aria-label'), 'Change 1')
  assert.match(
    await activeChange.evaluate((el) => el.closest('.cm-line').textContent),
    /Sampling at Noon\}Undo/,
  )
  await click('Next change')
  await page.locator('.inlineChoices[aria-current][aria-label="Change 2"]').waitFor()
  await click('Previous change')
  await rendered('Untitled document')
  await page.setViewportSize({ width: 320, height: 700 })
  assert.ok(await page.locator('.proposal').evaluate((row) => row.scrollWidth <= row.clientWidth))
  await click('Preview selected')
  await click('PDF')
  await rendered('Sampling at Noon')
  assert.ok(
    await label.evaluate(
      (el) => el.getBoundingClientRect().height < 32 && el.scrollWidth <= el.clientWidth,
    ),
  )
  assert.match(await text.innerText(), /Start writing here/)
  const preview = await download('Export PDF')
  assert.match(preview.name, / - preview\.pdf$/)
  assert.notDeepEqual(preview.bytes, originalPdf.bytes)
  assert.equal(await label.innerText(), 'Preview of edit')
  await click('Source')
  await page.setViewportSize({ width: 1440, height: 900 })
  assert.equal(await source(), original)
  await click('Undo change 2')
  await page.locator('.proposal').waitFor({ state: 'hidden' })
  assert.equal(await source(), original.replace('Untitled document', 'Sampling at Noon'))
  const accepted = await download('Export PDF')
  assert.equal(accepted.name, originalPdf.name)
  assert.deepEqual(accepted.bytes, preview.bytes)
  await click('History')
  await page.getByText('Before AI edit').first().click()
  await click('Build')
  await rendered('Untitled document')
  assert.equal(await source(), original)
  await page.getByLabel('Editing mode').selectOption('Assisted')
  await request()
  await rendered('Sampling at Noon')
  assert.match(await text.innerText(), /afternoon peak/)
  await click('Undo change 2')
  await rendered('Untitled document')
  await click('Restore change 2')
  await rendered('Sampling at Noon')
  await click('Undo all')
  await rendered('Untitled document')
  assert.equal(await source(), original)
  assert.deepEqual((await download('Export PDF')).bytes, originalPdf.bytes)
  assert.equal(calls.length, 2)
  // A chat request must retain its review requirement across a layout change.
  await page.getByLabel('Editing mode').selectOption('Autopilot')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Chat')
  await page.getByLabel('Chat context').selectOption('Edit')
  await draft.fill('Update title and introduction.')
  await click('Preview request')
  assert.match(await page.locator('.requestMeta').innerText(), /Assisted/)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByLabel('Editing mode').waitFor({ state: 'visible' })
  assert.match(await page.locator('.requestMeta').innerText(), /Assisted/)
  await click('Send to ChatGPT')
  await page.locator('.proposal').waitFor({ timeout: 90000 })
  await rendered('Sampling at Noon')
  assert.equal(await source(), original)
  await click('Undo all')
  await rendered('Untitled document')
  assert.equal(calls.length, 3)
  assert.deepEqual(errors, [])
  console.log('Review selection, partial preview, history and rejection passed')
} finally {
  await browser.close()
}
