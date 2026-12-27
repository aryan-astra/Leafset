import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  cacheDir: '.cache/vite-citation-test',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser
try {
  await server.listen()
  const host = new URL(server.resolvedUrls.local[0]).origin
  browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(30000)
  const errors = []
  const requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host) return route.abort()
    if (url.pathname === '/api/literature') {
      const body = route.request().postDataJSON()
      requests.push(body)
      if (body.provider === 'arXiv')
        return route.fulfill({
          json: {
            xml: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/hep-th/9901001v2</id><title>Test archive</title><author><name>Test Author</name></author><published>1999-01-01</published></entry></feed>',
          },
        })
      const first = {
        title: 'Synthetic title',
        authors: ['Test Author'],
        year: '2024',
        id: '10.1234/test_1',
      }
      return route.fulfill({
        json: { articles: [first, { ...first, title: 'Second title', id: '10.1234/test1' }] },
      })
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} })
    return route.continue()
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
  const dialog = page.locator('dialog[open]')
  const query = dialog.getByLabel('Literature query')
  const records = dialog.locator('.record')
  await page.goto(host, { timeout: 90000 })
  await click('Continue locally')
  await click('Blank document')
  await click('Create project')
  const source = page.locator('.cm-content')
  await source.focus()
  await page.keyboard.press('Control+Home')
  await click('Find literature')
  await query.fill('Synthetic')
  assert.equal(requests.length, 0)
  await click('Search')
  await records.first().getByRole('button', { name: 'Add reference' }).click()
  await dialog.getByText(/Saved to references.bib/).waitFor()
  await records.last().getByText('Review BibTeX').click()
  assert.match(await records.last().locator('pre').innerText(), /@misc\{doi101234test1-2,/)
  await click('Add reference')
  assert.equal(await dialog.getByRole('button', { name: 'In project' }).count(), 2)
  await query.fill('Archive')
  assert.equal(await records.count(), 0)
  await page.setViewportSize({ width: 340, height: 700 })
  await dialog.getByLabel('Catalog').selectOption('arXiv')
  await click('Search')
  await dialog.getByText('Review BibTeX').click()
  assert.match(await dialog.locator('pre').innerText(), /eprint = \{hep-th\/9901001v2\}/)
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await click('Add reference')
  await dialog.getByText(/Saved to references.bib/).waitFor()
  await click('Close')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: /^References 3/ }).click()
  await dialog.getByLabel('Find citation').fill('Second title')
  await dialog.getByRole('button', { name: /doi101234test1-2/ }).click()
  assert.match(await source.innerText(), /\\cite\{doi101234test1-2\}/)
  assert.deepEqual(requests, [
    { query: 'Synthetic', provider: 'Crossref' },
    { query: 'Archive', provider: 'arXiv' },
  ])
  await click('Back to projects')
  await click('New project')
  await click('Create project')
  await click('New file')
  await dialog.getByLabel('Name', { exact: true }).fill('references.bib/section.tex')
  await click('Create file')
  await click('Find literature')
  await query.fill('Synthetic')
  await click('Search')
  await records.first().getByRole('button', { name: 'Add reference' }).click()
  await dialog.getByText(/A folder already uses this file name/).waitFor()
  assert.equal(await dialog.getByText(/Saved to references.bib/).count(), 0)
  assert.deepEqual(errors, [])
  console.log('Desktop and narrow mocked catalog search, save, review and insertion passed')
} finally {
  await browser?.close()
  await server.close()
}
