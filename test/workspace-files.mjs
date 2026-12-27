import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { pack, unpack } from '../src/archive.ts'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(30000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const button = (name) => page.getByRole('button', { name, exact: true }).last()
const click = (name) => button(name).click()
const source = page.locator('.cm-content')
const form = page.getByLabel('Name', { exact: true })
const action = async (path, name) => {
  await click('Manage ' + path)
  await page.getByRole('menuitem', { name, exact: true }).click()
}
async function warning(message) {
  const modal = page.getByRole('dialog', { name: 'Check the file' })
  await modal.waitFor()
  assert.match(await modal.innerText(), message)
  await modal.getByRole('button', { name: 'Close' }).click()
}

try {
  // Keep Vite hot reloads from replacing the document during these transactions.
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
  await source.waitFor()
  await click('New file')
  await form.fill('Main.tex/notes.tex')
  await click('Create file')
  await warning(/folder/i)
  await form.fill('notes.tex/figure.tex')
  await click('Create file')
  await source.focus()
  await page.keyboard.insertText('Synthetic figure')
  await action('notes.tex/figure.tex', 'Rename file')
  await form.fill('NOTES.tex/Figure.tex')
  await click('Save')
  assert.equal(await source.innerText(), 'Synthetic figure')
  await action('NOTES.tex/Figure.tex', 'Rename file')
  await click('Save')
  assert.equal(await source.innerText(), 'Synthetic figure')
  const chooser = page.waitForEvent('filechooser')
  await click('Add files')
  await (
    await chooser
  ).setFiles({
    name: 'parts.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(pack({ 'readme.md': 'Skipped', 'notes.tex': 'Conflict' })),
  })
  await warning(/folder/i)
  await click('Project settings')
  const download = page.waitForEvent('download')
  await click('Export source ZIP')
  const files = unpack(await readFile(await (await download).path()))
  assert.deepEqual(Object.keys(files).sort(), ['NOTES.tex/Figure.tex', 'main.tex'])
  assert.equal(files['NOTES.tex/Figure.tex'], 'Synthetic figure')
  await click('Close')
  await click('Comments')
  await page.getByLabel('Comment', { exact: true }).fill('Check this caption.')
  await click('Add comment')
  await click('Close')
  await action('NOTES.tex/Figure.tex', 'Remove file')
  await click('Remove')
  await click('History')
  await page.getByText('Before removal').first().click()
  await click('NOTES.tex/Figure.tex')
  await click('Comments')
  await page.getByText('Check this caption.', { exact: true }).waitFor()
  await click('Close')
  await click('History')
  await page.getByText('Before restore').first().click()
  assert.equal(await button('NOTES.tex/Figure.tex').count(), 0)
  assert.deepEqual(errors, [])
  console.log('File conflicts, rename, ZIP round trip and restored comments passed')
} finally {
  await browser.close()
}
