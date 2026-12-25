import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { pack, unpack } from '../src/archive.ts'

process.env.VITE_LEAFSET_HOSTED = 'true'
const server = await createServer({
  cacheDir: '.cache/vite-hosted-test',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser
try {
  await server.listen()
  const host = new URL(server.resolvedUrls.local[0]).origin
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(16000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === host && url.pathname === '/api/insights') return route.fulfill({ status: 204 })
    if (url.origin === host && url.pathname === '/api/storage/config')
      return route.fulfill({ json: { providers: [] } })
    if (url.origin === host && url.pathname === '/api/repository')
      return route.fulfill({ json: { stars: 1, slug: 'aryan-astra/Leafset' } })
    if (url.origin === host && url.pathname === '/api/literature') {
      assert.deepEqual(route.request().postDataJSON(), { query: 'Synthetic', provider: 'Crossref' })
      return route.fulfill({
        json: {
          articles: [{ id: '10.1234/test', title: 'Test', authors: ['Example Author'], year: '2024' }],
        },
      })
    }
    if (url.origin !== host || url.pathname.startsWith('/api/')) {
      errors.push(url.origin + url.pathname)
      return route.abort()
    }
    return route.continue()
  })
  await page.addInitScript(() => {
    if (!sessionStorage.inside) {
      localStorage.leafsetRoutes = JSON.stringify({ Edit: 'Connected', Chat: 'Key:Claude' })
      sessionStorage.leafsetLinks = JSON.stringify([
        { provider: 'Claude', credential: crypto.randomUUID() },
      ])
    }
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('Synthetic', { create: true })
    Object.defineProperty(window, 'LanguageModel', {
      value: {
        availability: async () => 'available',
        create: async () => ({ destroy() {}, prompt: async () => 'Synthetic local answer' }),
      },
    })
  })
  const button = (name) => page.getByRole('button', { name, exact: true }).last()
  const click = (name) => button(name).click()
  const openStorage = () => page.getByRole('button', { name: /^Storage/ }).click()
  const dialog = page.locator('dialog[open]')
  await page.goto(host + '/?demo=editor')
  await button('Continue locally').waitFor()
  assert.doesNotMatch(await page.locator('main').innerText(), /Local setup guide|Open workspace/)
  const choices = ['Continue with ChatGPT', 'Continue with Claude', 'Continue locally']
  for (const [width, height] of [
    [320, 640],
    [375, 720],
    [768, 840],
    [1024, 768],
    [1440, 840],
  ]) {
    await page.setViewportSize({ width, height })
    for (const choice of choices) {
      const box = await button(choice).boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height)
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await click(choices[0])
  assert.equal(
    await dialog.getByRole('link', { name: 'Open ChatGPT' }).getAttribute('href'),
    'https://chatgpt.com/',
  )
  await button('Connect my ChatGPT plan').waitFor()
  await click('Use OpenAI API key')
  assert.equal(await dialog.getByLabel('Provider').inputValue(), 'OpenAI')
  await dialog.getByLabel('API key', { exact: true }).waitFor()
  await click('Close')
  await click(choices[1])
  assert.equal(
    await dialog.getByRole('link', { name: 'Open Claude' }).getAttribute('href'),
    'https://claude.ai/new',
  )
  await click('Use Claude API key')
  assert.equal(await dialog.getByLabel('Provider').inputValue(), 'Claude')
  await button('Connect to use Claude').waitFor()
  await click('Close')
  await click('Continue locally')
  await click('Settings')
  await click('AI connections')
  await dialog.getByLabel('Provider').selectOption('Ollama')
  await button('Connect to use Ollama').waitFor()
  await click('Close')
  await click('Settings')
  await button('Connect ChatGPT').waitFor()
  await dialog.locator('.ruleSet summary').click()
  for (const task of ['Edit', 'Chat', 'Illustration']) {
    const rule = page.getByLabel(task + ' route')
    assert.equal(await rule.inputValue(), 'ChatGPT')
    assert.equal(await rule.locator('option[value="Connected"],option[value^="Key:"]').count(), 0)
  }
  await openStorage()
  assert.equal(await dialog.locator('.storageServices button').count(), 2)
  for (const provider of ['Google Drive', 'Dropbox']) {
    await dialog.getByRole('button', { name: provider, exact: true }).click()
    await button('Choose ' + provider + ' folder').waitFor()
    assert.equal(await dialog.getByText(/Advanced ZIP|Client ID|Client secret/).isVisible(), false)
  }
  await button('Choose folder').waitFor()
  await click('Close')

  const files = {
    'main.tex': String.raw`\documentclass{article}
\begin{document}
Synthetic workspace
\end{document}`,
    'data.bin': new Uint8Array([0, 12, 255]),
  }
  await click('Import')
  const chooser = page.waitForEvent('filechooser')
  await click('Overleaf, Prism or Leafset ZIP')
  await (
    await chooser
  ).setFiles({
    name: 'synthetic.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(pack(files)),
  })
  await click('Open project')
  await page.locator('.cm-content').waitFor()
  await click('Project settings')
  await click('Local agent · MCP')
  await button('Connect for MCP').waitFor()
  await click('Close')
  await click('Project settings')
  const download = page.waitForEvent('download')
  await click('Export source ZIP')
  assert.deepEqual(unpack(await readFile(await (await download).path())), files)
  await click('Close')
  await click('Find literature')
  await dialog.getByLabel('Literature query').fill('Synthetic')
  await click('Search')
  await click('Add reference')
  await dialog.getByText(/Saved to references.bib/).waitFor()
  await click('Close')
  await click('Collaborate')
  await button('Invite to project').waitFor()
  await click('Close')
  await click('Toggle conversation')
  await page.getByLabel('Chat context').selectOption('General')
  const send = async (message) => {
    await page.getByLabel('Message Leafset').fill(message)
    await click('Send message')
  }
  await send('Describe this paper')
  assert.match(await page.getByLabel('Outgoing prompt').inputValue(), /Describe this paper/)
  await page.getByLabel('Paste the answer').fill('Synthetic manual answer')
  await click('Add to chat')
  await page.getByText('Synthetic manual answer', { exact: true }).waitFor()
  await page.getByRole('button', { name: /Model and provider/ }).click()
  await page
    .getByRole('group', { name: 'Model and provider' })
    .getByRole('combobox')
    .selectOption('Browser')
  await page.keyboard.press('Escape')
  await send('What is a table?')
  await page.getByText('Synthetic local answer', { exact: true }).waitFor()
  await click('Settings')
  await openStorage()
  await click('Choose folder')
  await click('Save a copy to folder')
  await click('Restore as new project')
  await dialog.getByText(/Added .* to Projects/).waitFor()
  await click('Close')
  await click('Back to projects')
  await page.reload()
  await page.locator('.openProject').nth(1).waitFor()
  await page.setViewportSize({ width: 320, height: 740 })
  await click('Settings')
  await dialog.locator('.ruleSet summary').click()
  assert.equal(await page.getByLabel('Chat route').inputValue(), 'Browser')
  assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth))
  await click('Close')
  await click('Import')
  await button('Join live project').waitFor()
  await click('Close')
  assert.deepEqual(errors, [])
  console.log('Hosted entry, AI, storage, ZIP, references and collaboration controls passed')
} finally {
  await browser?.close()
  await server.close()
}
