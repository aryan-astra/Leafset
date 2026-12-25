import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
process.env.LEAFSET_PORT = String(probe.address().port)
const host = 'http://127.0.0.1:' + process.env.LEAFSET_PORT
probe.close()
await once(probe, 'close')
const sample = randomUUID(),
  token = randomUUID()
const failures = []
let asks = 0,
  zip
const model = 'synthetic-text'
globalThis.fetch = async (url, o) => {
  const u = new URL(url)
  assert.equal(o.redirect, 'error')
  if (u.href === 'https://api.github.com/repos/aryan-astra/Leafset')
    return Response.json({ stargazers_count: 1 })
  if (u.host === 'api.anthropic.com') {
    assert.equal(o.headers['x-api-key'], sample)
    if (u.pathname.endsWith('/models'))
      return Response.json({ data: [{ id: model, max_input_tokens: 2000 }] })
    assert.equal(JSON.parse(o.body).model, model)
    asks++
    return Response.json({
      usage: { input_tokens: 50, cache_read_input_tokens: 150, output_tokens: 27 },
      content: [{ type: 'text', text: JSON.stringify({ note: 'Synthetic reply', edits: [] }) }],
    })
  }
  if (u.host === 'oauth2.googleapis.com') return Response.json({ access_token: token, expires_in: 3600 })
  if (u.host === 'www.googleapis.com') {
    assert.equal(o.headers.Authorization, 'Bearer ' + token)
    if (u.pathname.includes('upload')) {
      zip = o.body.subarray(o.body.indexOf(Buffer.from('PK')), o.body.lastIndexOf(Buffer.from('\r\n--')))
      return Response.json({ id: 'saved' })
    }
    if (u.searchParams.has('alt')) return new Response(zip)
    return Response.json({ files: zip ? [{ id: 'saved', name: 'Saved.zip', size: zip.length }] : [] })
  }
  failures.push(u.host)
  throw Error('Unexpected endpoint')
}
const { server } = await import('../server.mjs')
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 840 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(11000)
  p.on('pageerror', (e) => failures.push(e.message))
  await p.route('**/*', (r) => {
    const url = new URL(r.request().url())
    if (url.origin !== host) {
      failures.push(url.host)
      return r.abort()
    }
    if (url.pathname === '/api/session')
      return r.fulfill({ json: { status: 'disconnected', sharing: false } })
    return r.continue()
  })
  await p.goto(host)
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  await click('Use Claude API key')
  await p.getByLabel('API key', { exact: true }).fill(sample)
  await click('Add key')
  await p.getByLabel('Available models').selectOption(model)
  await click('Use model')
  await click('Research paper')
  await click('Create project')
  await p.locator('.cm-content').waitFor()
  await click('Toggle conversation')
  await p.getByLabel('Message Leafset').fill('Explain the paper')
  await click('Send message')
  assert.equal(await p.locator('dialog[open]').count(), 0)
  await p.getByText('Synthetic reply', { exact: true }).waitFor()
  assert.equal(asks, 1)
  await click('Token usage')
  await p.getByText('Input limit · 10%', { exact: true }).waitFor()
  await p.getByText('227 tokens', { exact: true }).waitFor()
  await p.keyboard.press('Escape')
  await click('Settings')
  await p.locator('button.setting').filter({ hasText: 'Storage' }).click()
  await click('Google Drive')
  assert.equal(await p.getByLabel('Client ID').isVisible(), false)
  await p.getByText('Manual backup options').click()
  await p.getByLabel('Client ID').fill('example.apps.googleusercontent.com')
  await click('Connect Google Drive')
  const grant = new URL(
    await p.getByRole('link', { name: 'Authorize Google Drive' }).getAttribute('href'),
  )
  assert.equal(grant.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file')
  const cb = new URL(grant.searchParams.get('redirect_uri'))
  cb.searchParams.set('state', grant.searchParams.get('state'))
  cb.searchParams.set('code', randomUUID())
  const popup = await b.newPage()
  await popup.goto(cb.href)
  assert.equal(popup.url(), host + '/connected')
  await popup.close()
  await click('Save a copy to Drive')
  await p.getByText(/^Saved .*zip/).waitFor()
  await p.setViewportSize({ width: 340, height: 740 })
  await click('Restore as new project')
  await p.getByText(/Added .*\(copy\) to Projects/).waitFor()
  await click('Disconnect')
  const persisted = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  for (const value of [sample, token]) assert.ok(!persisted.includes(value))
  assert.deepEqual(failures, [])
  console.log(
    'Production key, request review, Drive authorization and restored ZIP passed with mocked upstreams.',
  )
} finally {
  await b.close()
  server.closeAllConnections()
  server.close()
}
