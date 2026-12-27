import { chromium } from 'playwright'
import { strToU8, zipSync } from 'fflate'
import { unpack } from '../src/archive.ts'
import { readFile, mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const page = await b.newPage({ viewport: { width: 1366, height: 820 }, reducedMotion: 'reduce' })
const failures = []
const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
page.on('pageerror', (e) => failures.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('404')) failures.push(m.text().slice(0, 180))
})
page.setDefaultTimeout(10000)
const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
const match = (selector) => page.locator(selector)
const ready = async () => {
  await match('.page canvas').first().waitFor({ timeout: 80000 })
  await match('.textLayer span').first().waitFor({ timeout: 12000 })
}
const capture = async (name) => page.screenshot({ path: '.cache/' + name + '.png' })
const download = async (name) => {
  const wait = page.waitForEvent('download', { timeout: 80000 })
  await click(name)
  return readFile(await (await wait).path())
}
const input = match('.cm-content')
let calls = 0
try {
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url())
    if (u.origin !== host) {
      failures.push('External connection: ' + u.origin)
      return route.abort()
    }
    if (u.pathname === '/api/session')
      return route.fulfill({ json: { sharing: true, status: 'connected' } })
    if (u.pathname === '/api/repository') return route.fulfill({ status: 404 })
    if (u.pathname === '/api/models')
      return route.fulfill({
        json: {
          models: [
            { slug: 'first', displayName: 'Default test model' },
            { slug: 'second', displayName: 'Selected test model' },
          ],
        },
      })
    if (u.pathname === '/api/edit') {
      calls++
      const q = route.request().postDataJSON()
      assert.equal(q.confirm, true)
      assert.equal(q.model, 'second')
      assert.equal(q.file, 'main.tex')
      assert.equal(q.target, 'Summer')
      const response = { note: 'Changed one word', edits: [{ before: 'Summer', after: 'Winter' }] }
      return route.fulfill({ json: { text: JSON.stringify(response) } })
    }
    return route.continue()
  })
  await page.goto(host)
  await click('Continue locally')
  const src = {
    'example/main.tex': String.raw`\documentclass{article}
\begin{document}
\section{Summer}
\input{chapters/part}
\end{document}`.replace(/\r?\n/g, '\r\n'),
    'example/chapters/part.tex': 'Notes on shade.',
    'example/sources.bib': '@book{key, title={Test}}',
    'example/images/raw.bin': new Uint8Array([255, 3, 1]),
  }
  await click('Import')
  // This external ZIP wraps the paper in a folder. A Leafset export instead
  // marks the root to preserve an intentional top-level source directory.
  const archive = zipSync(
    Object.fromEntries(
      Object.entries(src).map(([path, data]) => [path, typeof data === 'string' ? strToU8(data) : data]),
    ),
  )
  const wait = page.waitForEvent('filechooser')
  await click('Overleaf, Prism or Leafset ZIP')
  await (
    await wait
  ).setFiles({ name: 'paper.zip', mimeType: 'application/zip', buffer: Buffer.from(archive) })
  await click('Open project')
  assert.equal(await page.getByRole('switch').getAttribute('aria-checked'), 'false')
  await click('Build PDF')
  await input.focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText('\n% Saved while the compiler was running')
  await match('.problem')
    .filter({ hasText: /Source changed during build/ })
    .waitFor({ timeout: 80000 })
  assert.equal(await match('.page canvas').count(), 0)
  await page
    .getByRole('button', { name: /^Build( PDF)?$/ })
    .first()
    .click()
  await ready()
  console.log('Built imported paper', await match('.result').innerText())
  assert.match(await match('.textLayer').first().innerText(), /Summer/)
  const pdf = await download('Export PDF')
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF')
  await click('Project settings')
  const saved = unpack(await download('Export source ZIP'))
  assert.equal(saved['chapters/part.tex'], src['example/chapters/part.tex'])
  assert.deepEqual(saved['images/raw.bin'], src['example/images/raw.bin'])
  await click('Close')
  await click('Back to projects')
  await page.reload()
  const opening = Date.now()
  await page.locator('.openProject').first().click()
  await ready()
  console.log('Reopened cached PDF with selectable text in', Date.now() - opening, 'ms')
  assert.match(await match('.textLayer').first().innerText(), /Summer/)
  assert.equal(await page.getByRole('switch').getAttribute('aria-checked'), 'false')
  await click('chapters/part.tex')
  assert.equal(await input.count(), 1)
  await input.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText(' \\unknowncommand')
  await click('Build')
  await match('.problem').waitFor({ timeout: 80000 })
  assert.equal(await match('.page canvas').count(), 1)
  await capture('broken')
  await click('Undo')
  await click('Build')
  await match('.result').filter({ hasText: / s$/ }).waitFor({ timeout: 80000 })
  console.log('Recovered', await match('.result').innerText())
  await click('main.tex')
  await input.focus()
  for (const key of [
    'Control+Home',
    'ArrowDown',
    'ArrowDown',
    'End',
    'ArrowLeft',
    ...Array(6).fill('Shift+ArrowLeft'),
  ])
    await page.keyboard.press(key)
  await click('Edit selection')
  assert.equal(
    await page.getByLabel('Message Leafset').evaluate((el) => el === document.activeElement),
    true,
  )
  await page.getByLabel('Message Leafset').fill('Change the season')
  await page.getByRole('button', { name: /Model and provider/ }).click()
  await page.getByLabel('ChatGPT model').selectOption('second')
  await page.keyboard.press('Escape')
  await click('Send message')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await match('.proposal').waitFor({ timeout: 80000 })
  assert.match(await input.innerText(), /Summer/)
  await capture('review')
  await click('Keep all')
  assert.match(await input.innerText(), /Winter/)
  assert.equal(calls, 1)
  await click('History')
  await page.getByText('Before AI edit').first().click()
  assert.match(await input.innerText(), /Summer/)
  await click('Attach files')
  await page
    .locator('input[type=file]')
    .last()
    .setInputFiles({ name: 'reference.pdf', mimeType: 'application/pdf', buffer: pdf })
  await page.waitForFunction(
    () => document.querySelector('[aria-label="Preview file"]')?.value === 'reference.pdf',
  )
  await ready()
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Source')
  await click('Toggle files')
  await click('chapters/part.tex')
  assert.equal(await input.count(), 1)
  await input.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText(' Added on mobile.')
  await click('Back to projects')
  await page.reload()
  await page.locator('.openProject').first().click()
  assert.equal(await page.getByLabel('Preview file').inputValue(), 'reference.pdf')
  await click('Toggle files')
  await click('chapters/part.tex')
  assert.match(await input.innerText(), /Added on mobile/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await click('Back to projects')
  const folder = await mkdtemp('.cache/project-')
  await mkdir(folder + '/sections')
  await writeFile(folder + '/sections/body.tex', 'One paragraph.')
  await writeFile(
    folder + '/article.tex',
    '\\documentclass{article}\\begin{document}\\input{sections/body}\\end{document}',
  )
  await click('Import')
  const directory = page.waitForEvent('filechooser')
  await click('Project folder')
  await (await directory).setFiles(folder)
  await click('Open project')
  await click('Toggle files')
  await click('sections/body.tex')
  assert.match(await input.innerText(), /One paragraph/)
  assert.deepEqual(failures, [])
  console.log(
    'ZIP, PDF, error recovery, mocked ChatGPT, undo, attachment and narrow-screen persistence passed',
  )
} catch (e) {
  console.log(failures)
  await capture('browser-failure')
  console.log((await match('body').innerText()).slice(-740))
  throw e
} finally {
  await b.close()
}
