import assert from 'node:assert/strict'
import { once } from 'node:events'
import { registerHooks } from 'node:module'
import { createServer } from 'node:net'
import { test } from 'node:test'

test('The local feedback route validates the session and forwards just the approved fields', async (t) => {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  const origin = 'http://127.0.0.1:' + port
  probe.close()
  await once(probe, 'close')
  const local = fetch
  const outbound = t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }))
  // Use the actual HTTP handler without initializing the local SDK or any OAuth connections.
  const hooks = registerHooks({
    load(url, context, next) {
      if (url !== new URL('../scripts/chatgpt.mjs', import.meta.url).href) return next(url, context)
      return {
        format: 'module',
        shortCircuit: true,
        source:
          "export * from './chatgpt.mjs?stub'; export const loadChatGPT = () => ({ createChatGPT: () => null })",
      }
    },
  })
  const originalPort = process.env.LEAFSET_PORT
  t.after(() => {
    if (originalPort === undefined) delete process.env.LEAFSET_PORT
    else process.env.LEAFSET_PORT = originalPort
  })
  process.env.LEAFSET_PORT = String(port)
  const { server } = await import('../server.mjs').finally(() => hooks.deregister())
  t.after(() => server.close())
  if (!server.listening) await once(server, 'listening')
  const home = await local(origin)
  const cookie = home.headers.get('set-cookie').split(';')[0]
  await home.body.cancel()
  const note = { kind: 'bug', message: '  Synthetic issue  ', email: ' sender@example.test ' }
  const send = (headers = {}, body = JSON.stringify(note)) =>
    local(origin + '/api/feedback?synthetic=ignored', {
      method: 'POST',
      headers: {
        origin,
        cookie,
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
        'x-leafset': 'feedback',
        'x-local-only': 'synthetic',
        ...headers,
      },
      body,
      duplex: 'half',
    })
  assert.equal((await local(origin + '/api/feedback')).status, 403)
  for (const headers of [
    { cookie: '' },
    { cookie: 'leafset=wrong' },
    { origin: 'https://example.test' },
    { 'content-type': 'text/plain' },
    { 'sec-fetch-site': 'same-site' },
    { 'x-leafset': 'storage' },
  ])
    assert.equal((await send(headers)).status, 403)
  for (const body of [
    '{',
    JSON.stringify({ ...note, project: 'Synthetic' }),
    JSON.stringify({ ...note, email: 'invalid' }),
    ' '.repeat(24576) + JSON.stringify(note),
    new ReadableStream({
      start(controller) {
        // Valid JSON with a short trimmed message, but over the byte limit on the wire.
        const bytes = Buffer.from(JSON.stringify({ ...note, message: '\u3000'.repeat(8200) + 'x' }))
        controller.enqueue(bytes.subarray(0, 12000))
        controller.enqueue(bytes.subarray(12000))
        controller.close()
      },
    }),
  ])
    assert.equal((await send({}, body)).status, 400)
  assert.equal(outbound.mock.callCount(), 0)
  const response = await send()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const [url, options] = outbound.mock.calls[0].arguments
  assert.equal(url, 'https://leafset.pages.dev/api/feedback')
  assert.equal(options.method, 'POST')
  assert.equal(options.redirect, 'error')
  assert.equal(options.credentials, 'omit')
  assert.ok(options.signal instanceof AbortSignal)
  assert.deepEqual(options.headers, {
    origin: 'https://leafset.pages.dev',
    'content-type': 'application/json',
    'sec-fetch-site': 'same-origin',
    'x-leafset': 'feedback',
  })
  assert.deepEqual(JSON.parse(options.body), {
    kind: 'bug',
    message: 'Synthetic issue',
    email: 'sender@example.test',
  })
  for (const [status, upstream] of [
    [429, new Response('synthetic', { status: 429 })],
    [503, new Response('synthetic', { status: 503 })],
    [502, Response.redirect('https://example.test')],
    [502, Response.json({ ok: false })],
    [502, new Response(' '.repeat(1024) + '{"ok":true}')],
    [502, undefined],
  ]) {
    outbound.mock.mockImplementationOnce(async () => {
      if (!upstream) throw Error('Synthetic network failure')
      return upstream
    })
    const result = await send()
    assert.equal(result.status, status)
    assert.deepEqual(await result.json(), { ok: false })
  }
})
