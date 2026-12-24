import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { connection, callback } from '../scripts/connections.mjs'
const host = '127.0.0.1:4173'
const call = (route, data) =>
  connection(route, data, undefined, host, { instructions: 'review', input: 'draft' })
test('User keys stay scoped to their own provider and explicit request', async (t) => {
  const key = randomUUID()
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    calls.push(url)
    assert.equal(o.redirect, 'error')
    assert.ok(Object.values(o.headers).some((v) => v.includes(key)))
    assert.ok(!url.includes(key))
    if (url.endsWith('/models'))
      return Response.json({
        data: [{ id: 'sample' }],
        models: [{ name: 'models/sample', supportedGenerationMethods: ['generateContent'] }],
      })
    assert.ok(o.body.includes('draft') && !o.body.includes(key))
    const block = { type: 'text', text: 'answer' }
    return Response.json({
      content: [block],
      output: [{ type: 'message', content: [block] }],
      candidates: [{ content: { parts: [block] } }],
      choices: [{ message: { content: 'answer' } }],
    })
  })
  assert.ok((await call('add-key', { provider: 'unknown', key })).error)
  for (const provider of [
    'OpenAI',
    'Gemini',
    'Claude',
    'Groq',
    'OpenRouter',
    'Mistral',
    'DeepSeek',
    'Grok',
    'Perplexity',
  ]) {
    const result = await call('add-key', { provider, key })
    assert.ok(result.credential)
    assert.ok(!JSON.stringify(result).includes(key))
    const data = { credential: result.credential, model: 'sample' }
    const before = calls.length
    assert.ok((await call('drive-list', data)).error)
    assert.ok((await call('ask', data)).error)
    assert.equal(before, calls.length)
    assert.equal((await call('ask', { ...data, confirm: true })).text, 'answer')
    await call('forget', data)
    assert.ok((await call('edit', { ...data, confirm: true })).error)
    assert.equal(before + 1, calls.length)
  }
})
test('Local callbacks require a matching pending flow and yield a single-use result', async (t) => {
  const token = randomUUID(),
    bytes = Buffer.from('PKtest')
  let challenge
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    if (url.endsWith('/token') || url.endsWith('/auth/keys')) {
      const verifier =
        typeof o.body === 'string' ? JSON.parse(o.body).code_verifier : o.body.get('code_verifier')
      assert.equal(createHash('sha256').update(verifier).digest('base64url'), challenge)
      return Response.json({ key: token, access_token: token, expires_in: 3600 })
    }
    assert.equal(o.headers.Authorization, 'Bearer ' + token)
    if (url.includes('/upload/')) {
      assert.ok(o.body.includes(bytes))
      return Response.json({ id: 'zip1' })
    }
    if (url.includes('alt=media')) return new Response(bytes)
    return Response.json({ data: [], files: [{ id: 'zip1' }] })
  })
  for (const provider of ['Drive', 'OpenRouter']) {
    const { ticket, url } = await call('start-auth', {
      provider,
      clientId: 'example.apps.googleusercontent.com',
    })
    const params = new URL(url).searchParams
    challenge = params.get('code_challenge')
    const back = new URL(params.get('redirect_uri') || params.get('callback_url'))
    back.searchParams.set('code', randomUUID())
    if (provider === 'Drive') {
      assert.ok(!(await callback(back)))
      back.searchParams.set('state', params.get('state'))
    }
    assert.ok((await call('auth-result', { ticket })).waiting)
    assert.ok(await callback(back))
    assert.ok(!(await callback(back)))
    const r = await call('auth-result', { ticket })
    assert.ok(!JSON.stringify(r).includes(token))
    assert.ok((await call('auth-result', { ticket })).error)
    if (provider !== 'Drive') continue
    const data = { credential: r.credential, name: 'test.zip', bytes: bytes.toString('base64') }
    assert.ok((await call('ask', { ...data, confirm: true })).error)
    assert.ok((await call('drive-save', data)).error)
    assert.equal((await call('drive-save', { ...data, confirm: true })).id, 'zip1')
    assert.equal((await call('drive-list', data)).files[0].id, 'zip1')
    assert.equal((await call('drive-read', { ...data, id: 'zip1' })).bytes, data.bytes)
  }
})
