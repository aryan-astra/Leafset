import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 780 } })
  p.setDefaultTimeout(10000)
  const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (r.url().includes('/api/') || /^https:/.test(r.url())) errors.push(r.url())
  })
  await p.goto(host + '/?demo=editor')
  await p.locator('.cm-content').waitFor()
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  await click('Settings')
  for (const [provider, task] of [
    ['Claude', 'Chat'],
    ['Gemini', 'Edit'],
  ]) {
    await click('AI connections')
    await p.getByRole('combobox', { name: 'Provider' }).selectOption(provider)
    await click('Preview connection')
    await p.getByLabel('Available models').selectOption('preview-text')
    await p.getByLabel('Use for').selectOption(task)
    await click('Use model')
  }
  await p.locator('.ruleSet summary').click()
  assert.equal(await p.getByLabel('Chat route').inputValue(), 'Key:Claude')
  assert.equal(await p.getByLabel('Edit route').inputValue(), 'Key:Gemini')
  await click('Close')
  for (const name of ['Gemini', 'Claude']) {
    if (name === 'Claude') await click('Toggle conversation')
    await p.getByLabel('Message Leafset').fill('Explain the example')
    await click('Preview request')
    await p
      .getByText(name + ' · preview-text', { exact: false })
      .first()
      .waitFor()
    await click('Close')
  }
  await p.reload()
  await p.locator('.cm-content').waitFor()
  await p.getByLabel('Message Leafset').fill('Edit paragraph')
  await click('Send message')
  await p.getByRole('dialog', { name: 'AI connections' }).waitFor()
  assert.equal(await p.getByRole('combobox', { name: 'Provider' }).inputValue(), 'Gemini')
  await click('Preview connection')
  assert.equal(await p.getByLabel('Use for').inputValue(), 'Edit')
  assert.deepEqual(errors, [])
  console.log('Separate chat and editing routes, preview review and reconnect passed')

  const local = await b.newPage({ viewport: { width: 1280, height: 780 } })
  local.setDefaultTimeout(10000)
  const press = (name) => local.getByRole('button', { name, exact: true }).last().click()
  const provider = local.getByRole('combobox', { name: 'Provider' })
  const model = local.getByLabel('Available models')
  const settings = () => local.locator('button.setting').filter({ hasText: 'AI connections' })
  const key = 'synthetic-' + randomUUID()
  const links = new Map()
  const failures = []
  let asks = 0
  let photos = 0
  let restoreUnavailable = false
  local.on('pageerror', (error) => failures.push(error.message))
  await local.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host) {
      failures.push(url.origin)
      return route.abort()
    }
    const respond = (json) => route.fulfill({ json })
    if (url.pathname === '/api/storage/config') return respond({ providers: [] })
    if (url.pathname === '/api/session') return respond({ status: 'disconnected', sharing: false })
    if (url.pathname === '/api/repository') return route.fulfill({ status: 404 })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const body = route.request().postDataJSON()
    if (url.pathname === '/api/add-key') {
      if (body.provider === 'Claude' && body.key !== key)
        return respond({ error: 'Authentication failed. Check your API key and reconnect.' })
      if (body.provider === 'Ollama') assert.deepEqual(body, { provider: 'Ollama' })
      const link = {
        provider: body.provider,
        credential: randomUUID(),
        expires: Date.now() + 3600000,
        models: [body.provider === 'Ollama' ? 'local-text:latest' : 'test-claude'],
      }
      links.set(link.credential, link)
      return respond(link)
    }
    if (url.pathname === '/api/restore-links') {
      if (restoreUnavailable) return route.fulfill({ status: 503, body: '' })
      return respond({
        links: body.credentials.map((credential) => links.get(credential)).filter(Boolean),
      })
    }
    if (url.pathname === '/api/check-key') return respond(links.get(body.credential))
    if (url.pathname === '/api/forget') {
      links.delete(body.credential)
      return respond({})
    }
    if (url.pathname === '/api/transcribe') {
      photos++
      assert.equal(links.get(body.credential)?.provider, 'Claude')
      assert.equal(body.model, 'test-claude')
      assert.equal(body.confirm, true)
      assert.match(body.jpeg, /^\/9j\//)
      assert.deepEqual(Object.keys(body).sort(), ['confirm', 'credential', 'jpeg', 'model'])
      return respond({ text: 'x = y', usage: { input: 18, output: 3 } })
    }
    if (url.pathname === '/api/ask') {
      assert.equal(links.get(body.credential)?.provider, 'Ollama')
      assert.equal(body.model, 'local-text:latest')
      assert.equal(body.confirm, true)
      asks++
      return respond({ text: JSON.stringify({ note: 'Local smoke-test answer.', edits: [] }) })
    }
    failures.push(url.pathname)
    return route.abort()
  })
  await local.goto(host)
  await press('Use Claude API key')
  assert.equal(
    await local.getByRole('link', { name: 'Claude Console' }).getAttribute('href'),
    'https://platform.claude.com/settings/keys',
  )
  await provider.selectOption('Gemini')
  assert.equal(
    await local.getByRole('link', { name: 'Google AI Studio' }).getAttribute('href'),
    'https://aistudio.google.com/apikey',
  )
  await provider.selectOption('Claude')
  await local.getByLabel('API key', { exact: true }).fill('bad-synthetic-key')
  await press('Add key')
  await local.getByText(/Authentication failed/).waitFor()
  await local.getByLabel('API key', { exact: true }).fill(key)
  await press('Add key')
  await provider.getByRole('option', { name: 'Claude · Connected' }).waitFor({ state: 'attached' })
  await model.selectOption('test-claude')
  await press('Use model')
  await press('Research paper')
  await press('Create project')
  await local.locator('.cm-content').waitFor()
  await press('Whiteboard to LaTeX')
  const png = await local.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1])
  await local
    .getByLabel('Whiteboard photo')
    .setInputFiles({ name: 'example.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await local.getByText('Use a connected image model').click()
  assert.equal(photos, 0)
  await press('Send photo to Claude')
  await local.waitForFunction(() => document.querySelector('dialog textarea')?.value === 'x = y')
  assert.equal(photos, 1)
  assert.ok(!(await local.locator('.cm-content').innerText()).includes('x = y'))
  await press('Close')
  assert.ok(
    !(await local.evaluate(() =>
      JSON.stringify([localStorage, sessionStorage]).includes('example.png'),
    )),
  )
  await press('Settings')
  await settings().click()
  await provider.selectOption('Ollama')
  await press('Connect Ollama')
  await model.selectOption('local-text:latest')
  await local.getByLabel('Use for').selectOption('Chat')
  await press('Use model')
  assert.match(await settings().innerText(), /2 connected/)
  await press('Close')
  const sessionData = await local.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  assert.ok(!sessionData.includes(key))
  await local.reload()
  await press('Settings')
  await settings().getByText('2 connected', { exact: true }).waitFor()
  await settings().click()
  await provider.selectOption('Ollama')
  assert.equal(await model.inputValue(), 'local-text:latest')
  await press('Check connection and refresh models')
  await local.getByText('Connection checked. Models refreshed.').waitFor()
  await local.setViewportSize({ width: 340, height: 760 })
  assert.ok(await local.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await press('Close')
  await local.setViewportSize({ width: 1280, height: 780 })
  await local.locator('.openProject').first().click()
  await local.locator('.cm-content').waitFor()
  await press('Toggle conversation')
  await local.getByLabel('Message Leafset').fill('Explain this example')
  await press('Send message')
  assert.equal(await local.locator('dialog[open]').count(), 0)
  await local.getByText('Local smoke-test answer.', { exact: true }).waitFor()
  assert.equal(asks, 1)
  await press('Settings')
  restoreUnavailable = true
  await local.evaluate(() => window.dispatchEvent(new Event('focus')))
  await settings().getByText('0/2 connected', { exact: true }).waitFor()
  await settings().click()
  await provider.selectOption('Ollama')
  await local.getByRole('status').getByText('Status unavailable', { exact: true }).waitFor()
  restoreUnavailable = false
  await local.evaluate(() => window.dispatchEvent(new Event('focus')))
  await local.getByRole('status').getByText('Connected', { exact: true }).waitFor()
  links.clear()
  await local.evaluate(() => window.dispatchEvent(new Event('focus')))
  await local.getByText('Connection ended. Reconnect to use Ollama.').waitFor()
  await press('Remove connection')
  assert.deepEqual(failures, [])
  console.log(
    'Credential validation, narrow layout, local request approval, restore and reconnect passed',
  )
} finally {
  await b.close()
}
