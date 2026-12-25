import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import {
  addBrowserKey,
  browserStatus,
  browserRequest,
  clearBrowserKeys,
  needsFirstUse,
} from '../src/browserKeys.ts'
import { cloudProviders } from '../scripts/providers.mjs'

const add = (provider, key = randomUUID()) => addBrowserKey(provider, key, new AbortController().signal)
const request = { confirm: true, request: 'Revise sentence', model: 'test', target: 'Synthetic source' }

test('Only fixed cloud providers accept a browser key and each origin is covered by Pages CSP', async (t) => {
  const csp = (await readFile('scripts/pages-headers.txt', 'utf8'))
    .match(/connect-src ([^;]+)/)[1]
    .split(' ')
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    if (url.endsWith('/key')) return Response.json({ data: { label: 'example' } })
    if (url.endsWith('/capabilities')) return Response.json({ operations: ['example'] })
    return Response.json({
      data: [
        {
          id: 'test',
          type: 'chat',
          access: 'standard',
          endpoints: ['/v2/chat/completions', '/api/v1/chat/completions'],
        },
      ],
      models: [{ id: 'test', name: 'models/test', supportedGenerationMethods: ['generateContent'] }],
    })
  })
  for (const provider of [
    'Ollama',
    'LM Studio',
    'Compatible',
    'constructor',
    'https://example.test',
    'Drive',
  ]) {
    await assert.rejects(add(provider))
  }
  await assert.rejects(add('OpenAI', 'bad\nkey'))
  assert.equal(calls.length, 0)
  for (const [provider, base] of Object.entries(cloudProviders)) {
    const key = randomUUID(),
      origin = new URL(base).origin
    assert.ok(csp.includes(origin) && origin.startsWith('https://'))
    const link = await add(provider, key)
    assert.ok(!JSON.stringify(link).includes(key))
    assert.deepEqual(link.models, ['test'], provider)
    assert.ok(calls.length)
    for (const { url, options } of calls.splice(0)) {
      assert.equal(new URL(url).origin, origin)
      assert.equal(options.method, 'GET')
      assert.equal(options.cache, 'no-store')
      assert.equal(options.redirect, 'error')
      assert.equal(options.credentials, 'omit')
      assert.equal(options.referrerPolicy, 'no-referrer')
      assert.ok(!url.includes(key))
      if (provider === 'Claude')
        assert.equal(options.headers['anthropic-dangerous-direct-browser-access'], 'true')
      if (!(provider === 'Sarvam' && url.endsWith('/models')))
        assert.ok(JSON.stringify(options.headers).includes(key))
    }
    await browserRequest('forget', link)
  }
})
test('Sarvam browser keys are verified on use and never sent to the public catalog', async (t) => {
  const key = randomUUID()
  let accepted = true
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/v2/models')) {
      assert.ok(!JSON.stringify(options.headers).includes(key))
      return Response.json({
        data: [{ id: 'test', type: 'chat', access: 'standard', endpoints: ['/v2/chat/completions'] }],
      })
    }
    assert.equal(url, 'https://api.sarvam.ai/v2/chat/completions')
    assert.equal(options.headers['api-subscription-key'], key)
    return accepted
      ? Response.json({ choices: [{ message: { content: 'ok' } }] })
      : new Response(null, { status: 401 })
  })
  const link = await add('Sarvam', key)
  await browserRequest('check-key', link)
  assert.ok(needsFirstUse(link.credential))
  await browserRequest('ask', { ...link, ...request })
  assert.ok(!needsFirstUse(link.credential))
  accepted = false
  await assert.rejects(browserRequest('ask', { ...link, ...request }), /401/)
  assert.equal(browserStatus(link.credential), undefined)
})
test('Reviews are scoped and confirmed, and image requests exclude editor context', async (t) => {
  const key = randomUUID()
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/models'))
      return Response.json({ data: [{ id: 'test', supported_reasoning_efforts: ['low'] }] })
    sent.push({ url, options })
    return Response.json({
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'reply' }] }],
    })
  })
  const { credential } = await add('OpenAI', key)
  const data = { ...request, credential, effort: 'low', provider: 'Ollama', extra: 'ignored' }
  await assert.rejects(browserRequest('edit', { ...data, confirm: false }))
  await assert.rejects(browserRequest('sarvam-tool', data))
  await assert.rejects(browserRequest('ask', { ...data, effort: 'high' }))
  await assert.rejects(browserRequest('transcribe', { ...data, jpeg: 'https://example.test' }))
  assert.equal(sent.length, 0)
  for (const route of ['ask', 'edit']) {
    assert.equal((await browserRequest(route, data)).text, 'reply')
    const { url, options } = sent.pop()
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.ok(!options.body.includes(key) && !options.body.includes(credential))
    assert.equal(options.headers.Authorization, 'Bearer ' + key)
    const body = JSON.parse(options.body)
    assert.equal(body.reasoning.effort, 'low')
    assert.equal(body.store, false)
    assert.deepEqual(JSON.parse(body.input), { request: request.request, target: request.target })
    assert.match(body.instructions, route === 'ask' ? /read-only/ : /LaTeX editor/)
  }
  const jpeg = Buffer.from([255, 216, 255, ...Array(24).fill(1), 255, 217]).toString('base64')
  await browserRequest('transcribe', { ...data, jpeg })
  const { options } = sent.pop()
  assert.ok(options.body.includes(jpeg) && !options.body.includes(request.target))
  clearBrowserKeys()
  assert.equal(browserStatus(credential), undefined)
})
test('Revocation, replacement, inactivity and cancellation invalidate the original handle', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  let status = 200
  const key = randomUUID()
  const calls = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (status === 0) throw Error(key)
    if (status !== 200) return new Response(key, { status })
    if (options.body)
      return new Promise((_, reject) =>
        options.signal.addEventListener('abort', () => reject(options.signal.reason)),
      )
    return Response.json({ data: [{ id: 'test' }] })
  })
  const old = await add('Claude', key)
  const next = await add('Claude')
  assert.equal(browserStatus(old.credential), undefined)
  status = 401
  await assert.rejects(browserRequest('check-key', next), /401/)
  assert.equal(browserStatus(next.credential), undefined)
  status = 0
  await assert.rejects(add('Claude', key), (e) => !e.message.includes(key) && e.message.includes('CORS'))
  status = 200
  const stale = await add('OpenAI')
  now += 3600001
  const count = calls.mock.callCount()
  await assert.rejects(browserRequest('ask', { ...stale, ...request }), /Reconnect/)
  assert.equal(calls.mock.callCount(), count)
  const active = await add('OpenAI')
  const pending = browserRequest('edit', { ...active, ...request })
  await browserRequest('forget', active)
  await assert.rejects(pending, /abort/i)
  await assert.rejects(browserRequest('edit', { ...active, ...request }), /Reconnect/)
})
