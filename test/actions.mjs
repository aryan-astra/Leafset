import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, reducedMotion: 'reduce' })
const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const errors = [],
  sent = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(15000)
const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
const send = async (input) => {
  await page.getByLabel('Message Leafset').fill(input)
  await click('Send message')
}
const review = page.getByRole('dialog', { name: 'Review action' })
const closed = () => review.waitFor({ state: 'hidden', timeout: 85000 })
let proposal
async function request(q, action) {
  proposal = action
  await send(q)
  assert.equal(await page.getByRole('dialog', { name: 'Review what you share' }).count(), 0)
}
const zip = async () => {
  const result = page.waitForEvent('download', { timeout: 100000 })
  await click('Download ZIP')
  const archive = unzipSync(await readFile(await (await result).path()))
  await closed()
  for (const pdf of Object.values(archive))
    assert.equal(Buffer.from(pdf.subarray(0, 5)).toString(), '%PDF-')
  return archive
}
try {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host) {
      errors.push('External connection')
      return route.abort()
    }
    const json = (body) => route.fulfill({ json: body })
    if (url.pathname === '/api/storage/config' && route.request().method() === 'GET' && !url.search)
      return json({ providers: [], claude: false })
    if (url.pathname === '/api/session') return json({ sharing: true, status: 'connected' })
    if (url.pathname === '/api/models')
      return json({ models: [{ slug: 'dynamic', displayName: 'Current model' }] })
    if (url.pathname === '/api/repository') return json({ slug: 'aryan-astra/Leafset', stars: 0 })
    if (url.pathname === '/api/ask') {
      sent.push(route.request().postDataJSON())
      return json({ text: JSON.stringify({ note: 'Proposal', edits: [], action: proposal }) })
    }
    if (url.pathname === '/api/edit') {
      const body = route.request().postDataJSON()
      sent.push(body)
      return json({
        text: JSON.stringify({
          note: 'Revised the opening.',
          edits: [{ before: 'Start writing here.', after: 'A revised introduction.' }],
        }),
      })
    }
    if (url.pathname.startsWith('/api/')) {
      errors.push(url.pathname)
      return route.abort()
    }
    return route.continue()
  })
  await page.goto(host)
  await click('Continue locally')
  await click('Blank document')
  await click('Create project')
  await page.locator('.cm-content').waitFor()
  await click('Toggle conversation')
  await click('Workspace actions')
  await click('Create 10 PDFs')
  assert.equal(await page.getByLabel('Message Leafset').inputValue(), 'Create 10 PDFs')
  await click('Send message')
  await review.getByText(/10 numbered/).waitFor()
  await click('Discard')
  await send('/help')
  await click('Open AI connections')
  await click('Send message')
  await page.getByRole('dialog', { name: 'AI connections' }).waitFor()
  await click('Close')
  await send('build pdf')
  await click('Confirm')
  await closed()
  await page.locator('.page canvas').first().waitFor()
  await send('Zoom in')
  await page.locator('[title="Fit width"]', { hasText: '115%' }).waitFor()
  await send('Zoom out')
  await page.locator('[title="Fit width"]', { hasText: '100%' }).waitFor()
  await send('create 10 more pdf')
  const copies = Object.values(await zip())
  assert.equal(copies.length, 10)
  assert.ok(copies.every((pdf) => Buffer.compare(pdf, copies[0]) === 0))
  assert.equal(sent.length, 0)
  await send('Rewrite the opening sentence.')
  assert.equal(await page.getByRole('dialog', { name: 'Review what you share' }).count(), 0)
  await page
    .locator('.cm-content ins.replacement', { hasText: 'A revised introduction.' })
    .waitFor({ timeout: 85000 })
  const edit = sent.pop()
  assert.equal(edit.file, 'main.tex')
  assert.match(edit.target, /\\begin\{document\}/)
  assert.match(edit.target, /Start writing here/)
  await click('Undo all')
  await click('Toggle conversation')
  await page.getByLabel('Chat context').selectOption('Project')
  const file = 'main.tex',
    before = 'Start writing here.'
  await request('Prepare two named versions.', {
    type: 'pdf_batch',
    variants: ['One', 'Two'].map((name) => ({
      file,
      before,
      after: name + ' different paragraph.',
      name,
    })),
  })
  await review.getByText('Export 2 named PDFs').waitFor()
  assert.equal(sent[0].workspace, true)
  assert.equal(sent[0].model, 'dynamic')
  assert.equal(sent[0].context.workspace.active, file)
  assert.ok(Array.isArray(sent[0].context.workspace.outline))
  assert.ok(!('outline' in sent[0].context))
  assert.ok(sent[0].target.includes(before))
  const variants = await zip()
  assert.deepEqual(Object.keys(variants), ['One.pdf', 'Two.pdf'])
  assert.notEqual(Buffer.compare(variants['One.pdf'], variants['Two.pdf']), 0)
  assert.match(await page.locator('.cm-content').textContent(), /Start writing here/)
  await request('Could you help me enlarge the preview?', { type: 'zoom', value: 155 })
  await review.getByText('Zoom to 155%').waitFor()
  await click('Confirm')
  await page.locator('[title="Fit width"]', { hasText: '155%' }).waitFor()
  await request('Improve the opening', {
    type: 'edit_files',
    edits: [{ file, before, after: 'Approved passage.' }],
  })
  await review.getByText('Approved passage.').waitFor()
  assert.match(await page.locator('.cm-content').textContent(), /Start writing here/)
  await click('Build and apply')
  await closed()
  assert.match(await page.locator('.cm-content').textContent(), /Approved passage/)
  await click('History')
  await page.getByText('Before workspace action').first().waitFor()
  await click('Close')
  await page.setViewportSize({ width: 320, height: 720 })
  await click('Chat')
  await send('Create 10 PDFs')
  await review.waitFor()
  assert.ok(await review.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  assert.ok(
    await review
      .locator('h2')
      .evaluate((el) => el.clientHeight <= parseFloat(getComputedStyle(el).fontSize) * 1.6),
  )
  if (process.env.LEAFSET_SHOTS) await page.screenshot({ path: '.cache/action-phone.png' })
  await click('Discard')
  await send('Zoom to 140%')
  await page.locator('[title="Fit width"]', { hasText: '140%' }).waitFor({ state: 'attached' })
  await click('Chat')
  await send('Open comments')
  await page.getByLabel('Comment', { exact: true }).waitFor()
  await click('Close')
  assert.deepEqual(errors, [])
  console.log(
    'Local zoom, command guide, 10 identical PDFs, 2 distinct variants, model approval, undo checkpoint and mobile review passed.',
  )
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-550))
  await page.screenshot({ path: '.cache/action-failure.png' })
  throw e
} finally {
  await browser.close()
}
