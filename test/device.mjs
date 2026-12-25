import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { localOrigin, webOrigin, purposeFor } from '../src/device.ts'

// Serve both production bundles under their real origins without contacting either service.
const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({
  viewport: { width: 1366, height: 820 },
  reducedMotion: 'reduce',
})
context.setDefaultTimeout(7500)
const failures = []
const calls = []
const sample = randomUUID()
const credential = randomUUID()
let planApproval = randomUUID()
let planAccount = 'first@example.invalid'
const link = {
  credential,
  provider: 'Claude',
  model: 'test-model',
  models: ['test-model'],
  expires: Date.now() + 3600000,
}
const csp = (await readFile('scripts/pages-headers.txt', 'utf8'))
  .split('\n')[1]
  .split(': ')
  .slice(1)
  .join(': ')
  .trim()
context.on('page', (p) => p.on('pageerror', (e) => failures.push(e.message)))
await context.route('**/*', async (r) => {
  const req = r.request()
  const { origin, pathname: path } = new URL(req.url())
  if (['https://chatgpt.com/', 'https://claude.ai/new'].includes(req.url()))
    return r.fulfill({ contentType: 'text/html', body: '<title>Provider</title>' })
  if (origin === webOrigin || origin === localOrigin) {
    if (origin === webOrigin && path === '/api/insights') return r.fulfill({ status: 204 })
    if (path === '/api/storage/config') return r.fulfill({ json: { providers: [] } })
    if (path === '/api/repository') return r.fulfill({ json: { stars: 1, slug: 'aryan-astra/Leafset' } })
    if (!path.startsWith('/api/') && (path === '/' || /^\/(?:assets\/)?[\w.-]+$/.test(path))) {
      const file =
        (origin === webOrigin ? '.cache/hosted-dist' : 'dist') + (path === '/' ? '/index.html' : path)
      return r.fulfill({
        path: file,
        headers: origin === webOrigin && path === '/' ? { 'content-security-policy': csp } : {},
      })
    }
    if (origin === localOrigin && req.method() === 'POST') {
      const body = req.postDataJSON()
      calls.push(path)
      const ok = (json) => r.fulfill({ json })
      if (path === '/api/signin' || path === '/api/session') {
        if (path === '/api/signin') {
          if (!body.newProfile || body.reconsent) return ok({ error: 'Unexpected sign-in' })
          planAccount = body.pairing ? 'other@example.invalid' : 'third@example.invalid'
          planApproval = randomUUID()
        }
        if ('planApproval' in body && body.planApproval !== planApproval) return ok({ stalePlan: true })
        return ok({
          status: 'connected',
          sharing: true,
          identity: { email: planAccount },
          ...(body.pairing && { profileLabel: 'Personal', approval: planApproval }),
        })
      }
      if (path === '/api/ask' && !body.credential && body.planApproval !== planApproval)
        return ok({ stalePlan: true })
      if (path === '/api/models')
        return ok({ models: [{ slug: 'plan-test', displayName: 'Plan test' }] })
      if (path === '/api/add-key' && body.key === sample && body.provider === 'Claude') return ok(link)
      if (path === '/api/restore-links' && body.credentials[0] === credential)
        return ok({ links: [link] })
      if (
        path === '/api/ask' &&
        body.confirm &&
        ((body.model === 'plan-test' && !body.credential) ||
          (body.credential === credential && body.model === 'test-model'))
      )
        return ok({ text: JSON.stringify({ note: 'Answer from ' + body.model, edits: [] }) })
      if (path === '/api/agent-start') return ok({ handle: randomUUID(), token: randomUUID() })
      if (path === '/api/agent-next') {
        await new Promise((resolve) => setTimeout(resolve, 250))
        return ok({})
      }
      if (path === '/api/cloud-connect' && body.key === sample)
        return ok({ credential, provider: 'Dropbox', expires: link.expires })
      if (path === '/api/cloud-list' && body.credential === credential) return ok({ files: [] })
      if (path === '/api/cloud-save' && body.credential === credential && body.bytes.startsWith('UEs'))
        return ok({})
      if (['/api/agent-stop', '/api/forget', '/api/cloud-forget'].includes(path)) return ok({})
    }
  }
  failures.push(origin + path)
  return r.abort()
})
const page = await context.newPage()
const button = (name, p = page) => p.getByRole('button', { name, exact: true }).last()
const click = (name, p) => button(name, p).click()
const approve = async (buttonName, accept = 'Allow connection') => {
  const pending = page.waitForEvent('popup')
  await click(buttonName)
  const pop = await pending
  await button(accept, pop).waitFor()
  assert.equal(new URL(pop.url()).origin, localOrigin)
  await click(accept, pop)
  await pop.getByText('Connected to leafset.pages.dev', { exact: true }).waitFor()
  return pop
}
async function send(name, model) {
  await page.getByLabel('Message Leafset').fill('Explain this paper')
  await click('Send message')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await page.getByText('Answer from ' + model, { exact: true }).waitFor()
}
try {
  assert.throws(() => purposeFor('signin', {}))
  assert.throws(() => purposeFor('disconnect', {}))
  assert.equal(purposeFor('ask', { credential: undefined }), 'plan')
  assert.equal(purposeFor('edit', { credential }), 'models')
  assert.equal(purposeFor('start-auth', { provider: 'Drive' }), 'storage')
  assert.equal(purposeFor('auth-result', { storage: true }), 'storage')
  for (const [label, url] of [
    ['ChatGPT', 'https://chatgpt.com/'],
    ['Claude', 'https://claude.ai/new'],
  ]) {
    const tab = await context.newPage()
    await tab.goto(webOrigin)
    await click('Continue with ' + label, tab)
    const other = tab.waitForEvent('popup')
    await tab.getByRole('link', { name: 'Open ' + label }).click()
    const provider = await other
    await provider.waitForURL(url)
    assert.equal(await provider.evaluate(() => window.opener), null)
    await button('Settings', tab).waitFor()
    const saved = await tab.evaluate(() => JSON.parse(localStorage.leafsetRoutes))
    assert.deepEqual([saved.Chat, saved.Edit, saved.Illustration], [label, label, 'ChatGPT'])
    await provider.close()
    await tab.close()
  }
  await page.goto(webOrigin)
  await click('Continue with ChatGPT')
  const cancel = page.waitForEvent('popup')
  await click('Connect my ChatGPT plan')
  const cancelled = await cancel
  await cancelled.getByText(planAccount, { exact: true }).waitFor()
  await click('Cancel', cancelled)
  await page.getByText('Connection cancelled.').waitFor()
  assert.deepEqual(calls, ['/api/session'])
  const popup = page.waitForEvent('popup')
  await click('Connect my ChatGPT plan')
  const plan = await popup
  await plan.setViewportSize({ width: 320, height: 568 })
  await plan.getByText(planAccount, { exact: true }).waitFor()
  await click('Use another ChatGPT account', plan)
  await plan.getByText('other@example.invalid', { exact: true }).waitFor()
  assert.equal(await plan.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.equal(await page.getByText('other@example.invalid', { exact: true }).count(), 0)
  assert.equal(calls.includes('/api/models'), false)
  await click('Allow connection', plan)
  await plan.getByText('Connected to leafset.pages.dev', { exact: true }).waitFor()
  await click('Research paper')
  await click('Create project')
  await page.locator('.cm-content').waitFor()
  await page.getByRole('button', { name: /Model and provider .*Plan test/ }).waitFor()
  await click('Toggle conversation')
  await send('ChatGPT', 'plan-test')
  await click('Settings')
  await click('AI connections')
  await page.locator('dialog[open]').getByLabel('Provider').selectOption('Claude')
  const models = await approve('Connect to use Claude')
  await page.getByLabel('API key', { exact: true }).fill(sample)
  await click('Add key')
  await page.getByLabel('Available models').selectOption('test-model')
  await click('Use model')
  await click('Close')
  await send('Claude', 'test-model')
  await click('Project settings')
  await click('Local agent · MCP')
  const agent = await approve('Connect for MCP')
  await click('Enable for this project')
  assert.equal(await page.getByLabel('MCP endpoint').inputValue(), localOrigin + '/mcp')
  await click('Disconnect agent')
  await click('Close')
  await click('Settings')
  await page.locator('button.setting').filter({ hasText: 'Storage' }).click()
  await page.getByRole('button', { name: 'Dropbox', exact: true }).click()
  await page.getByText('Manual backup options').click()
  await page.getByLabel('Backup service').selectOption('Dropbox')
  const storage = await approve('Connect to use Dropbox')
  await page.getByLabel('Dropbox access token').fill(sample)
  await click('Connect Dropbox')
  await click('Save a copy to Dropbox')
  await page.getByText(/^Saved .*zip/).waitFor()
  await click('Disconnect')
  await click('Close')
  const local = await context.newPage()
  await local.goto(localOrigin)
  await click('Continue locally', local)
  await click('Settings', local)
  await click('Use another ChatGPT account', local)
  await plan.getByText('Disconnected. You can close this window.').waitFor()
  assert.equal(planAccount, 'third@example.invalid')
  await local.close()
  await agent.close()
  await models.close()
  await storage.close()
  await click('Settings')
  await button('Connect ChatGPT').waitFor()
  await click('AI connections')
  await page.locator('dialog[open]').getByLabel('Provider').selectOption('Claude')
  await button('Connect to use Claude').waitFor()
  assert.ok(
    !(await page.evaluate(
      (key) => JSON.stringify([localStorage, sessionStorage]).includes(key),
      sample,
    )),
  )
  assert.equal(calls.filter((path) => path === '/api/ask').length, 2)
  assert.deepEqual(failures, [])
  console.log(
    'Verified two-origin pairing, cancellation, reviewed ChatGPT and Claude requests, MCP, ZIP backup and disconnect with test accounts.',
  )
} catch (error) {
  console.log('Failures:', failures, 'Local routes:', calls.slice(-12))
  throw error
} finally {
  await browser.close()
}
