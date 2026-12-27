import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
try {
  for (const width of [1440, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== host) return route.abort()
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404 })
      return route.continue()
    })
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    const open = async () => {
      await click('Open project')
      await page.locator('.cm-content').first().waitFor()
      await click('Back to projects')
    }
    await page.goto(host)
    await click('Continue locally')
    await click('Import')
    // Model the root-relative paths supplied by the browser's directory picker.
    await page.locator('input[webkitdirectory]').evaluate((picker) => {
      const transfer = new DataTransfer()
      for (const [name, text] of [
        ['paper.tex', '\\documentclass{article}\\begin{document}Example\\end{document}'],
        ['résumé-notes-with-a-long-filename.tex', 'Notes'],
      ]) {
        const file = new File([text], name)
        Object.defineProperty(file, 'webkitRelativePath', { value: 'Drafts/source/' + name })
        transfer.items.add(file)
      }
      picker.files = transfer.files
      picker.dispatchEvent(new Event('change', { bubbles: true }))
    })
    const main = page.getByLabel('Main document')
    assert.equal(await main.inputValue(), 'source/paper.tex')
    assert.equal(await page.getByLabel('Project name').inputValue(), 'Drafts')
    await open()
    const search = page.getByLabel('Find a project')
    await search.fill('RE\u0301SUME\u0301')
    const filename = 'source/résumé-notes-with-a-long-filename.tex'
    const match = page.locator('.matchPath')
    await match.waitFor()
    for (const layout of ['List', 'Gallery']) {
      await click(layout)
      assert.equal(await match.innerText(), filename)
      assert.ok(await match.evaluate((el) => el.getBoundingClientRect().right <= innerWidth))
      assert.ok(await page.locator('.scroll').evaluate((el) => el.scrollWidth <= el.clientWidth))
    }
    const exportZip = async () => {
      await click('Options for Drafts')
      await page.getByRole('menuitem', { name: 'Export source ZIP' }).click()
    }
    await page.evaluate(() => {
      const original = URL.createObjectURL
      URL.createObjectURL = () => {
        URL.createObjectURL = original
        throw Error('Download unavailable')
      }
    })
    await exportZip()
    await page.getByRole('alert').filter({ hasText: 'Download unavailable' }).waitFor()
    await click('Close')
    const downloaded = page.waitForEvent('download')
    await exportZip()
    const file = await (await downloaded).path()
    const zip = unzipSync(new Uint8Array(await readFile(file)))
    assert.deepEqual(Object.keys(zip).sort(), ['source/paper.tex', filename])
    await click('Import')
    const chooser = page.waitForEvent('filechooser')
    await click('Overleaf, Prism or Leafset ZIP')
    await (
      await chooser
    ).setFiles({
      name: 'Restored.zip',
      mimeType: 'application/zip',
      buffer: await readFile(file),
    })
    assert.equal(await main.inputValue(), 'source/paper.tex')
    await open()
    await page.getByRole('button', { name: 'Options for Restored' }).waitFor()
    console.log(width, 'folder structure, filename search and source ZIP round trip passed')
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
