import { chromium } from 'playwright'
import { once } from 'node:events'
import { registerHooks } from 'node:module'
import { createServer } from 'node:net'
import { randomBytes } from 'node:crypto'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import assert from 'node:assert/strict'
import { issuer } from '../scripts/claude-identity.mjs'

const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const host = 'http://127.0.0.1:' + probe.address().port
process.env.LEAFSET_PORT = String(probe.address().port)
probe.close()
await once(probe, 'close')
const config = {
  LEAFSET_STORAGE_ORIGIN: host,
  LEAFSET_STORAGE_KEY: randomBytes(32).toString('hex'),
  CLAUDE_CLIENT_ID: 'test-client',
  CLAUDE_CLIENT_SECRET: 'synthetic-secret',
}
const { privateKey, publicKey } = await generateKeyPair('ES256')
let nonce
const errors = []
globalThis.fetch = async (url) => {
  if (String(url) === 'https://openrouter.ai/api/v1/auth/keys')
    return Response.json({ key: 'synthetic-router-key' })
  if (String(url) === 'https://openrouter.ai/api/v1/key')
    return Response.json({ data: { label: 'synthetic' } })
  if (String(url) === 'https://openrouter.ai/api/v1/models')
    return Response.json({
      data: [{ id: 'aa/test' }, { id: 'anthropic/claude-sample' }, { id: 'google/gemini-sample' }],
    })
  if (String(url) === issuer + '/.well-known/openid-configuration')
    return Response.json({ issuer, jwks_uri: issuer + '/jwks.json' })
  if (String(url) === issuer + '/jwks.json')
    return Response.json({ keys: [{ ...(await exportJWK(publicKey)), alg: 'ES256', kid: 'test' }] })
  if (url === 'https://auth.claude.com/v1/oauth/token') {
    const id_token = await new SignJWT({
      sub: 'person',
      nonce,
      name: 'River Sample',
      email: 'sample@example.test',
      email_verified: true,
    })
      .setIssuedAt()
      .setIssuer(issuer)
      .setAudience('test-client')
      .setExpirationTime('3m')
      .setProtectedHeader({ alg: 'ES256', kid: 'test' })
      .sign(privateKey)
    return Response.json({ id_token })
  }
  errors.push('Unexpected server request')
  throw Error('Unexpected server request')
}
// Keep the actual HTTP and OAuth handlers, without reading the operator's
// private settings, initializing a local DevKit or inheriting other clients.
const mocks = new Map([
  [
    new URL('../scripts/local-oauth.mjs', import.meta.url).href,
    'export const localOAuth = () => (' + JSON.stringify(config) + ')',
  ],
  [
    new URL('../scripts/chatgpt.mjs', import.meta.url).href,
    "export * from './chatgpt.mjs?without-devkit'; export const loadChatGPT = () => ({ createChatGPT: () => null })",
  ],
])
const hooks = registerHooks({
  load(url, context, next) {
    if (!mocks.has(url)) return next(url, context)
    return { format: 'module', shortCircuit: true, source: mocks.get(url) }
  },
})
const { server } = await import('../server.mjs').finally(() => hooks.deregister())
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [1366, 340]) {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      reducedMotion: 'reduce',
    })
    context.setDefaultTimeout(8500)
    let outcome = 'cancel'
    await context.route('**/*', (r) => {
      const url = new URL(r.request().url())
      if (url.origin === host) {
        if (url.pathname === '/api/repository') return r.fulfill({ status: 404 })
        if (url.pathname === '/api/session')
          return r.fulfill({ json: { status: 'disconnected', sharing: false } })
        return r.continue()
      }
      if (url.origin === host.replace('127.0.0.1', 'localhost')) return r.continue()
      if (url.origin === 'https://openrouter.ai') {
        const target = new URL(url.searchParams.get('callback_url'))
        assert.equal(target.origin, host.replace('127.0.0.1', 'localhost'))
        assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
        target.searchParams.set('code', 'synthetic')
        return r.fulfill({
          contentType: 'text/html',
          body: '<script>location.replace(' + JSON.stringify(target.href) + ')</script>',
        })
      }
      if (url.origin === 'https://auth.claude.com') {
        if (outcome === 'cancel')
          return r.fulfill({
            headers: { 'cross-origin-opener-policy': 'same-origin' },
            contentType: 'text/html',
            body: 'Pending approval',
          })
        const target = new URL(url.searchParams.get('redirect_uri'))
        target.searchParams.set('state', url.searchParams.get('state'))
        target.searchParams.set('iss', issuer)
        if (outcome === 'denied') {
          target.searchParams.set('error', 'access_denied')
          target.searchParams.set('error_description', 'untrusted details')
        } else target.searchParams.set('code', 'synthetic')
        nonce = url.searchParams.get('nonce')
        return r.fulfill({
          contentType: 'text/html',
          body: '<script>location.replace(' + JSON.stringify(target.href) + ')</script>',
        })
      }
      errors.push(url.origin)
      return r.abort()
    })
    const p = await context.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(host)
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    const other = await context.newPage()
    await other.goto(host)
    await other.getByRole('button', { name: 'Continue locally' }).click()
    await other.getByRole('button', { name: 'Settings' }).click()
    await other.getByRole('button', { name: 'Sign in with Claude' }).waitFor()
    for (const path of ['privacy', 'terms'])
      await other
        .locator('dialog[open] a[href="/' + path + '"]')
        .first()
        .waitFor()
    for (const tab of [p, other]) {
      const button = tab.locator(tab === p ? '.welcome .pill.claude' : 'button.claudeSignIn')
      assert.equal(
        await button.evaluate((el) => getComputedStyle(el).backgroundColor),
        tab === p ? 'rgb(215, 141, 109)' : 'rgb(20, 20, 19)',
      )
      assert.equal(
        await button.locator('.claudeSymbol').evaluate((el) => el.clientWidth),
        tab === p ? 21 : 20,
      )
      assert.ok(await button.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    }
    const hint = p.locator('#claudeTesters')
    await hint.getByText('Sign-in may fail').waitFor()
    const warning = await hint.boundingBox()
    const pill = await p.locator('.welcome .pill.claude').boundingBox()
    assert.ok(warning.x + warning.width <= width)
    assert.ok(width > 680 ? warning.x > pill.x + pill.width : warning.y >= pill.y + pill.height)
    const waiting = context.waitForEvent('page')
    await click('Continue with Claude')
    const popup = await waiting
    await popup.getByText('Pending approval').waitFor()
    const cancelled = p.waitForResponse((r) => r.url().endsWith('/api/auth/claude/cancel'))
    await click('Cancel sign-in')
    assert.equal((await cancelled).status(), 200)
    assert.ok(!(await context.cookies(host)).some((cookie) => cookie.name === 'ls-claude-state'))
    await popup.close()
    outcome = 'denied'
    await click('Continue with Claude')
    const alert = p.getByRole('alert')
    await alert.waitFor()
    assert.doesNotMatch(await alert.innerText(), /untrusted details|declined/i)
    await click('Dismiss')
    assert.equal(await p.evaluate(() => localStorage.lastEntry), 'Local')
    outcome = 'approved'
    await click('Continue with Claude')
    await p.locator('.library').waitFor()
    assert.equal(await p.evaluate(() => localStorage.leafsetRoutes), undefined)
    await p.reload()
    await click('Settings')
    await p.getByRole('button', { name: 'Sign out of Claude' }).waitFor()
    await p.locator('.portraitToggle').filter({ hasText: 'River Sample' }).waitFor()
    assert.ok(await p.locator('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    assert.doesNotMatch(
      await p.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie])),
      /River Sample|sample@example|synthetic-secret/,
    )
    await other.getByRole('button', { name: 'Sign out of Claude' }).waitFor()
    await click('Sign out of Claude')
    await p.getByRole('button', { name: 'Sign in with Claude' }).waitFor()
    assert.doesNotMatch(await p.locator('.portraitToggle').innerText(), /River Sample/)
    await other.getByRole('button', { name: 'Sign in with Claude' }).waitFor()
    assert.doesNotMatch(await other.locator('.portraitToggle').innerText(), /River Sample/)
    await other.close()
    await p.route('**/api/auth/claude/session', async (r) => {
      const profile = await (await r.fetch()).json()
      return r.fulfill({ json: { ...profile, remainingMs: 1500 } })
    })
    await click('Sign in with Claude')
    await p.getByRole('button', { name: 'Sign out of Claude' }).waitFor()
    await p.getByRole('button', { name: 'Sign in with Claude' }).waitFor()
    assert.doesNotMatch(await p.locator('.portraitToggle').innerText(), /River Sample/)
    await click('Claude model options')
    assert.equal(await p.getByLabel('Provider', { exact: true }).inputValue(), 'Claude')
    await click('Connect OpenRouter')
    const model = p.getByLabel('Available models')
    await model.waitFor()
    assert.equal(await model.inputValue(), 'anthropic/claude-sample')
    await p.getByLabel('Provider', { exact: true }).selectOption('Gemini')
    await click('View OpenRouter models')
    assert.equal(await model.inputValue(), 'google/gemini-sample')
    assert.equal(await p.evaluate(() => localStorage.leafsetRoutes), undefined)
    assert.doesNotMatch(
      await p.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
      /synthetic-router-key/,
    )
    await context.close()
  }
  assert.deepEqual(errors, [])
  console.log(
    'Claude profile sign-in, reload, separate writing route, sign-out and mobile settings passed with simulated consent.',
  )
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
