import { test } from 'node:test'
import assert from 'node:assert/strict'
import { storageAuth } from '../scripts/storage-auth.mjs'

const origin = 'https://leafset.example'
for (const provider of ['google', 'dropbox', 'onedrive']) {
  test(provider + ' consent binds account, callback, browser and refresh grant', async (t) => {
    const id = provider.toUpperCase()
    const config = {
      LEAFSET_STORAGE_ORIGIN: origin,
      LEAFSET_STORAGE_KEY: '42'.repeat(32),
      [id + '_CLIENT_ID']: 'public-id',
      [id + '_CLIENT_SECRET']: 'private-server-secret',
    }
    const cookies = new Map()
    const call = async (action, options = {}) => {
      const path = action === 'config' ? action : provider + '/' + action
      const request = new Request(origin + '/api/storage/' + path, {
        method: action === 'config' || action.startsWith('callback') ? 'GET' : 'POST',
        headers: {
          origin,
          'x-leafset': 'storage',
          cookie: [...cookies.values()].join('; '),
          ...options,
        },
      })
      const res = await storageAuth(request, config)
      for (const header of res.headers.getSetCookie()) {
        assert.match(header, /HttpOnly; SameSite=(Lax|Strict); Max-Age=\d+; Secure/)
        assert.doesNotMatch(header, /secret|fake-refresh/)
        cookies.set(header.split('=')[0], header.split(';')[0])
      }
      return res
    }
    let renewals = 0
    t.mock.method(globalThis, 'fetch', async (url, init) => {
      if (String(url).includes('token')) {
        assert.equal(init.body.get('client_secret'), 'private-server-secret')
        if (init.body.has('code')) {
          assert.equal(init.body.get('code'), 'synthetic-code')
          assert.ok(init.body.get('code_verifier').length >= 43)
        } else {
          assert.equal(init.body.get('refresh_token'), 'fake-refresh-' + renewals++)
        }
        return Response.json({
          access_token: 'fake-access',
          refresh_token: 'fake-refresh-' + renewals,
          expires_in: 3600,
        })
      }
      assert.equal(init.headers.Authorization, 'Bearer fake-access')
      return Response.json({
        user: { permissionId: 'fake-person' },
        account_id: 'fake-person',
        parentReference: { driveId: 'fake-person' },
      })
    })
    assert.deepEqual((await (await call('config')).json()).providers, [provider])
    assert.equal((await call('start', { origin: 'https://other.example' })).status, 403)
    assert.equal((await call('access')).status, 401)
    const start = await (await call('start')).json()
    const query = new URL(start.url).searchParams
    assert.equal(query.get('state'), start.state)
    assert.equal(query.get('code_challenge_method'), 'S256')
    assert.match(query.get('scope'), /drive\.file|AppFolder|files\.content\.write/)
    assert.ok(!start.url.includes('private-server-secret'))
    assert.match(await (await call('callback?state=x&code=no')).text(), /incomplete/)
    const land = 'callback?state=' + start.state + '&code=synthetic-code'
    const body = await (await call(land)).text()
    assert.match(body, /Connected/)
    assert.doesNotMatch(body, /synthetic-code|fake-|private-server-secret/)
    assert.match(await (await call(land)).text(), /incomplete/)
    const session = await (await call('access')).json()
    assert.match(session.account, /^[\w-]{43}$/)
    assert.equal(session.token, 'fake-access')
    assert.equal((await call('access', { 'x-account': 'unrelated' })).status, 409)
    assert.equal((await call('access', { 'x-account': session.account })).status, 200)
    const before = cookies.get('__Host-ls-' + provider + '-grant')
    assert.ok(before)
    const other = await (await call('start', { 'x-account': 'a'.repeat(43) })).json()
    assert.match(
      await (await call('callback?state=' + other.state + '&code=synthetic-code')).text(),
      /incomplete/,
    )
    assert.equal(cookies.get('__Host-ls-' + provider + '-grant'), before)
    assert.equal((await call('access', { cookie: 'bad=1' })).status, 401)
    await call('disconnect')
    assert.equal((await call('access')).status, 401)
  })
}
