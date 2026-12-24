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
    if (url.endsWith('/key')) return Response.json({ data: { label: 'Synthetic key' } })
    if (url.endsWith('/language-models')) return Response.json({ models: [{ id: 'sample' }] })
    if (url.endsWith('/models'))
      return Response.json({
        data: [{ id: 'sample' }],
        models: [{ name: 'models/sample', supportedGenerationMethods: ['generateContent'] }],
      })
    assert.ok(o.body.includes('draft') && !o.body.includes(key))
    const block = { type: 'text', text: 'answer' }
    return Response.json({
      content: [block],
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'answer' }] }],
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
    assert.ok(result.credential, provider + ' · ' + result.error)
    assert.ok(result.models.includes('sample'))
    assert.ok(!JSON.stringify(result).includes(key))
    const data = { credential: result.credential, model: 'sample' }
    const before = calls.length
    assert.ok((await call('drive-list', data)).error)
    assert.ok((await call('ask', data)).error)
    assert.equal(before, calls.length)
    assert.equal((await call('ask', { ...data, confirm: true })).text, 'answer')
    if (provider === 'Perplexity') {
      assert.equal(calls.at(-1), 'https://api.perplexity.ai/v1/responses')
      assert.equal((await call('ask', { ...data, model: 'sonar', confirm: true })).text, 'answer')
      assert.equal(calls.at(-1), 'https://api.perplexity.ai/chat/completions')
    }
    await call('forget', data)
    assert.ok((await call('edit', { ...data, confirm: true })).error)
    assert.equal(before + (provider === 'Perplexity' ? 2 : 1), calls.length)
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
    if (url.endsWith('/key')) return Response.json({ data: { label: 'OAuth test key' } })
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
    assert.ok(r.credential)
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

test('Paste verification uses authenticated endpoints, never an inference request', async (t) => {
  const key = randomUUID()
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.headers.Authorization, 'Bearer ' + key)
    return new Response(null, { status: 401 })
  })
  for (const provider of ['OpenRouter', 'Perplexity']) {
    const result = await call('add-key', { provider, key })
    assert.match(result.error, /Authentication failed/)
    assert.ok(!result.credential)
  }
  assert.deepEqual(calls, ['https://openrouter.ai/api/v1/key', 'https://api.perplexity.ai/v1/models'])
})

test('Only requested AI handles are restored until forgotten, rejected or idle', async (t) => {
  const key = randomUUID()
  let now = Date.now()
  let status = 200
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    status === 200 ? Response.json({ data: [{ id: 'sample' }] }) : new Response(null, { status }),
  )
  t.mock.method(Date, 'now', () => now)
  const first = await call('add-key', { provider: 'OpenAI', key })
  const second = await call('add-key', { provider: 'Groq', key })
  const restore = (credential) => call('restore-links', { credentials: [credential, 'unrecognized'] })
  assert.deepEqual((await restore(first.credential)).links, [first])
  assert.equal(fetch.mock.callCount(), 2)
  now += 3500000
  const renewed = await call('check-key', { credential: first.credential })
  assert.ok(renewed.expires > first.expires)
  now += 100001
  assert.deepEqual((await restore(first.credential)).links, [renewed])
  assert.deepEqual((await restore(second.credential)).links, [])
  status = 429
  assert.match((await call('check-key', { credential: first.credential })).error, /limit/)
  assert.deepEqual((await restore(first.credential)).links, [renewed])
  status = 401
  assert.match((await call('check-key', { credential: first.credential })).error, /reconnect/)
  assert.deepEqual((await restore(first.credential)).links, [])
})

test('Local models are discovered and served only by the chosen loopback server', async (t) => {
  const key = randomUUID()
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    requests.push(url)
    assert.equal(o.redirect, 'error')
    assert.equal(o.headers.Authorization, url.includes(':1234') ? 'Bearer ' + key : undefined)
    if (url.endsWith('/models'))
      return Response.json({
        data: [
          { id: 'example/local:latest' },
          ...(url.includes(':11434') ? [{ id: 'example:cloud' }] : []),
        ],
      })
    const { model, response_format } = JSON.parse(o.body)
    assert.equal(model, 'example/local:latest')
    assert.equal(response_format.type, 'json_schema')
    assert.deepEqual(response_format.json_schema.schema.required, ['note', 'edits'])
    return Response.json({ choices: [{ message: { content: '<think>reasoning</think>answer' } }] })
  })
  for (const provider of ['Ollama', 'LM Studio']) {
    const result = await call('add-key', {
      provider,
      key: provider === 'LM Studio' ? key : undefined,
      baseURL: 'https://should-not-be-used.invalid',
    })
    assert.deepEqual(result.models, ['example/local:latest'])
    const options = { credential: result.credential, confirm: true }
    assert.ok((await call('ask', { ...options, model: 'example:cloud' })).error)
    assert.equal((await call('ask', { ...options, model: 'example/local:latest' })).text, 'answer')
  }
  assert.deepEqual(requests, [
    'http://127.0.0.1:11434/v1/models',
    'http://127.0.0.1:11434/v1/chat/completions',
    'http://127.0.0.1:1234/v1/models',
    'http://127.0.0.1:1234/v1/chat/completions',
  ])
})
