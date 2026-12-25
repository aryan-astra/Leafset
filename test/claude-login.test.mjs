import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { issuer } from '../scripts/claude-identity.mjs'
import { storageAuth } from '../scripts/storage-auth.mjs'
import { onRequest } from '../functions/api/auth/claude/[[path]].js'

test('Claude verifies identity only, binds the initiating browser and discards provider tokens', async (t) => {
  const origin = 'https://leafset.example'
  const env = {
    LEAFSET_STORAGE_ORIGIN: origin,
    LEAFSET_STORAGE_KEY: '77'.repeat(32),
    CLAUDE_CLIENT_ID: 'test-client',
    CLAUDE_CLIENT_SECRET: 'synthetic-secret',
  }
  const { publicKey, privateKey } = await generateKeyPair('ES256')
  const cookies = new Map()
  const call = async (path, headers = {}) => {
    const request = new Request(origin + '/api/auth/claude/' + path, {
      method: path.startsWith('callback') ? 'GET' : 'POST',
      headers: { origin, 'x-leafset': 'profile', cookie: [...cookies.values()].join('; '), ...headers },
    })
    const res = await onRequest({ request, env })
    for (const header of res.headers.getSetCookie()) {
      assert.match(header, /HttpOnly; SameSite=(Lax|Strict); Max-Age=\d+; Secure/)
      assert.doesNotMatch(header, /test@|synthetic-secret|secret-token/)
      cookies.set(header.split('=')[0], header.split(';')[0])
    }
    return res
  }
  let nonce = '',
    claims = {},
    exchangeError = '',
    exchanges = 0
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    assert.equal(o.redirect, 'manual')
    if (String(url) === issuer + '/.well-known/openid-configuration')
      return Response.json({ issuer, jwks_uri: issuer + '/jwks.json' })
    if (String(url) === issuer + '/jwks.json')
      return Response.json({ keys: [{ ...(await exportJWK(publicKey)), kid: 'one', alg: 'ES256' }] })
    assert.equal(url, 'https://auth.claude.com/v1/oauth/token')
    const body = JSON.parse(o.body)
    assert.equal(body.client_secret, env.CLAUDE_CLIENT_SECRET)
    assert.ok(body.code_verifier.length >= 43)
    exchanges++
    if (exchangeError)
      return Response.json(
        { error: exchangeError, error_description: 'private information' },
        { status: 400 },
      )
    const token = await new SignJWT({
      nonce,
      name: 'Test Reader',
      email: 'test@example.org',
      email_verified: true,
      sub: 'subject',
      aud: 'test-client',
      iss: issuer,
      ...claims,
    })
      .setIssuedAt()
      .setExpirationTime('2m')
      .setProtectedHeader({ alg: 'ES256', kid: 'one' })
      .sign(privateKey)
    return Response.json({ id_token: token, access_token: 'secret-token' })
  })
  assert.equal(
    (await (await storageAuth(new Request(origin + '/api/storage/config'), env)).json()).claude,
    true,
  )
  assert.equal((await call('start', { origin: 'https://wrong.example' })).status, 403)
  assert.equal((await call('access')).status, 404)
  const start = async () => {
    const data = await (await call('start')).json()
    const url = new URL(data.url)
    assert.equal(url.origin, 'https://auth.claude.com')
    assert.equal(url.searchParams.get('scope'), 'openid email profile')
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
    assert.equal(url.searchParams.get('redirect_uri'), origin + '/api/auth/claude/callback')
    nonce = url.searchParams.get('nonce')
    assert.ok(nonce)
    return 'callback?state=' + data.state + '&code=sample&iss=' + encodeURIComponent(issuer)
  }
  const incomplete = async (path, headers) =>
    assert.match(await (await call(path, headers)).text(), /incomplete/)
  await incomplete((await start()).split('&iss=')[0])
  await incomplete((await start()) + '&error=access_denied')
  const missing = await start()
  const notify = await (await call(missing, { cookie: '' })).text()
  const state = new URL(missing, origin).searchParams.get('state')
  assert.ok(notify.includes(JSON.stringify({ state, ok: false })))
  assert.doesNotMatch(notify, /sample/)
  const invalid = await (await call('callback?state=%3Cunsafe%3E')).text()
  assert.doesNotMatch(invalid, /unsafe/)
  await call('cancel', { 'x-leafset-state': state })
  await incomplete(missing)
  assert.equal(exchanges, 0)
  for (const [code, reason] of [
    ['invalid_client', 'registration'],
    ['invalid_grant', 'expired'],
    ['</script>', 'exchange'],
  ]) {
    exchangeError = code
    const failure = await (await call(await start())).text()
    assert.ok(failure.includes('"issue":"' + reason + '"'))
    assert.doesNotMatch(failure, /private information|invalid_client|invalid_grant|synthetic-secret/)
    assert.equal(failure.match(/<\/script>/g).length, 1)
  }
  exchangeError = ''
  for (claims of [
    { nonce: 'wrong' },
    { aud: 'wrong' },
    { aud: ['wrong'] },
    { aud: ['test-client', 'wrong'] },
    { azp: 'wrong' },
    { iss: 'wrong' },
  ])
    await incomplete(await start())
  assert.deepEqual(await (await call('session')).json(), {})
  claims = { aud: ['test-client'], azp: 'test-client' }
  const path = await start()
  await call('cancel', { 'x-leafset-state': state })
  const html = await (await call(path)).text()
  assert.match(html, /Connected/)
  assert.doesNotMatch(html, /test@|subject|secret-token/)
  await incomplete(path)
  const profile = await (await call('session')).json()
  assert.deepEqual(profile.identity, { name: 'Test Reader', email: 'test@example.org' })
  assert.deepEqual(Object.keys(profile).sort(), ['avatarSeed', 'identity', 'remainingMs'])
  const duration = 8 * 3600 * 1000
  assert.ok(profile.remainingMs > 0 && profile.remainingMs <= duration)
  const now = Date.now()
  const clock = t.mock.method(Date, 'now', () => now + duration)
  assert.deepEqual(await (await call('session')).json(), {})
  clock.mock.restore()
  claims = { email_verified: undefined }
  await call(await start())
  assert.deepEqual((await (await call('session')).json()).identity, { name: 'Test Reader' })
  await call('disconnect')
  assert.deepEqual(await (await call('session')).json(), {})
})
