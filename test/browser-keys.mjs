import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { webOrigin } from '../src/device.ts'

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' })
const out = process.env.LEAFSET_WEB_KEYS_DIST || '.cache/hosted-dist'
const csp = (await readFile('scripts/pages-headers.txt', 'utf8')).match(
  /Content-Security-Policy: (.*)/,
)[1]
const key = randomUUID()
const failures = []
const messages = []
let discovery = 0
let status = 200
page.setDefaultTimeout(12000)
page.on('pageerror', (e) => failures.push(e.name))
page.on('console', (m) => {
  if (m.text().includes(key)) failures.push('secret in console')
})
await page.route('**/*', async (r) => {
  const req = r.request()
  const { origin, pathname: path } = new URL(req.url())
  const headers = { 'access-control-allow-origin': webOrigin }
  if (req.url().includes(key) || req.postData()?.includes(key)) failures.push('secret in body or URL')
  if (origin === webOrigin) {
    if (JSON.stringify(req.headers()).includes(key) || req.postData()?.includes('Synthetic prompt'))
      failures.push('private data on website')
    if (path === '/api/storage/config')
      return r.fulfill({ json: { providers: ['google', 'dropbox'], claude: true } })
    if (path === '/api/auth/claude/session') return r.fulfill({ json: {} })
    if (path === '/api/repository') return r.fulfill({ json: { stars: 1, slug: 'aryan-astra/Leafset' } })
    if (path === '/api/insights') return r.fulfill({ status: 204 })
    if (path === '/' || /^\/(?:assets\/)?[\w.-]+$/.test(path))
      return r.fulfill({
        path: out + (path === '/' ? '/index.html' : path),
        headers: path === '/' ? { 'content-security-policy': csp } : {},
      })
  }
  if (origin === 'https://api.anthropic.com') {
    if (
      req.headers()['x-api-key'] !== key ||
      req.headers()['anthropic-dangerous-direct-browser-access'] !== 'true'
    )
      failures.push('wrong auth')
    if (status === 0) return r.abort()
    if (status === 401) return r.fulfill({ status, headers, json: { error: key } })
    if (path === '/v1/models' && req.method() === 'GET') {
      discovery++
      return r.fulfill({ headers, json: { data: [{ id: 'synthetic-one' }, { id: 'synthetic-two' }] } })
    }
    if (path === '/v1/messages' && req.method() === 'POST') {
      const body = req.postDataJSON()
      messages.push(body)
      const edit = body.system.includes('LaTeX editor')
      const text = JSON.stringify(
        edit
          ? { note: 'Proposed change', edits: [{ before: 'Missing source.', after: 'New text.' }] }
          : { note: 'Synthetic answer', edits: [] },
      )
      return r.fulfill({ headers, json: { content: [{ type: 'text', text }] } })
    }
  }
  failures.push(origin + path)
  return r.abort()
})
const dialog = page.locator('dialog[open]')
const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
const provider = dialog.getByLabel('Provider', { exact: true })
const apiKey = dialog.getByLabel('API key', { exact: true })
const model = dialog.getByLabel('Available models')
const settings = async () => {
  await click('Settings')
  await page.locator('button.setting').filter({ hasText: 'AI connections' }).click()
}
const add = async () => {
  await apiKey.fill(key)
  await click('Add key')
}
const fits = async () => assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
try {
  await page.goto(webOrigin)
  await page.setViewportSize({ width: 320, height: 680 })
  await click('Use Claude API key')
  await fits()
  assert.equal(await provider.inputValue(), 'Claude')
  await apiKey.waitFor()
  await click('Close')
  await click('Continue locally')
  await click('Settings')
  await page.getByRole('button', { name: /^Storage/ }).click()
  await dialog.getByRole('button', { name: 'Google Drive' }).getByText('Connect').waitFor()
  await dialog.getByRole('button', { name: 'Dropbox' }).getByText('Connect · Beta').waitFor()
  await fits()
  await click('Close')
  await settings()
  await page.setViewportSize({ width: 320, height: 680 })
  await provider.selectOption('Compatible')
  assert.equal(await apiKey.count(), 0)
  await provider.selectOption('Claude')
  await fits()
  status = 0
  await add()
  await dialog.getByText(/CORS/).waitFor()
  await fits()
  assert.equal(await apiKey.inputValue(), '')
  status = 200
  await add()
  await model.selectOption('synthetic-two')
  await fits()
  await click('Use model')
  await click('Close')
  await page.setViewportSize({ width: 1366, height: 800 })
  await click('Blank document')
  await click('Create project')
  await page.locator('.cm-content').waitFor()
  await click('Toggle conversation')
  await page.getByLabel('Chat context').selectOption('General')
  const send = async (message) => {
    await page.getByLabel('Message Leafset').fill(message)
    await click('Send message')
  }
  await send('Synthetic prompt for chat')
  await page.getByText('Synthetic answer', { exact: true }).waitFor()
  await page.getByLabel('Chat context').selectOption('Edit')
  await send('Synthetic prompt for revision')
  await page.getByText(/did not match one unique passage/).waitFor()
  assert.ok(!(await page.locator('.cm-content').innerText()).includes('New text.'))
  assert.equal(messages.length, 2)
  assert.ok(messages.every((m) => m.model === 'synthetic-two'))
  assert.ok(!messages[0].messages[0].content.includes('Start writing here.'))
  assert.ok(messages[1].messages[0].content.includes('Start writing here.'))
  await settings()
  await click('Check connection and refresh models')
  await dialog.getByText(/Connection checked/).waitFor()
  assert.equal(await model.inputValue(), 'synthetic-two')
  status = 401
  await click('Check connection and refresh models')
  await dialog.getByText(/401/).waitFor()
  await apiKey.waitFor()
  assert.ok(!(await dialog.innerText()).includes(key))
  status = 200
  await add()
  await click('Disconnect')
  await apiKey.waitFor()
  await add()
  await model.waitFor()
  assert.equal(discovery, 4)
  assert.ok(
    !(await page.evaluate((k) => JSON.stringify([localStorage, sessionStorage]).includes(k), key)),
  )
  await page.reload()
  await settings()
  await provider.selectOption('Claude')
  await apiKey.waitFor()
  assert.equal(await apiKey.inputValue(), '')
  assert.equal(discovery, 4)
  assert.deepEqual(failures, [])
  console.log(
    'Browser key, direct chat, review, refresh, reconnect, forget, reload and narrow layout passed',
  )
} finally {
  await browser.close()
}
