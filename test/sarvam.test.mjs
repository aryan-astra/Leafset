import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { connection } from '../scripts/connections.mjs'
const call = (route, data, signal) =>
  connection(route, data, signal, '127.0.0.1:4173', { instructions: 'Return JSON', input: 'Rewrite' })
const provider = 'Sarvam'
const jpeg = Buffer.from([255, 216, 255, ...Array(24).fill(1), 255, 217]).toString('base64')
const model = {
  id: 'writing',
  type: 'chat',
  author: 'sarvam',
  access: 'standard',
  endpoints: ['/v2/chat/completions'],
  context_length: 128000,
  reasoning: { efforts: ['low', 'high'], default_effort: 'low' },
}
async function linked(t, send) {
  const key = randomUUID()
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const { origin, pathname } = new URL(url)
    assert.equal(origin, 'https://api.sarvam.ai')
    assert.equal(init.redirect, 'error')
    if (pathname === '/v2/models') {
      assert.deepEqual(init.headers, {})
      return Response.json({
        data: [
          model,
          { ...model, id: 'a-photo', author: 'other', supports_image_input: true },
          { ...model, id: 'embedded', type: 'embedding' },
          { ...model, id: 'private', access: 'provisioned' },
          { ...model, id: 'unsupported', endpoints: [] },
        ],
      })
    }
    assert.equal(init.headers['api-subscription-key'], key)
    if (pathname === '/doc-ai/v1/capabilities') return Response.json({ operations: ['split'] })
    return send(pathname, init)
  })
  const result = await call('add-key', { provider, key })
  assert(!JSON.stringify(result).includes(key))
  assert.ok(result.credential)
  return result
}
test('A public model list cannot authenticate a Sarvam workspace', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('/models') ? Response.json({ data: [model] }) : new Response(null, { status: 401 }),
  )
  assert.match((await call('add-key', { provider, key: randomUUID() })).error, /401/)
})
test('Sarvam lists standard chat models, applies reasoning, and checks vision separately', async (t) => {
  const sent = []
  const link = await linked(t, (path, init) => {
    assert.equal(path, '/v2/chat/completions')
    sent.push(JSON.parse(init.body))
    return Response.json({
      choices: [{ message: { content: 'done' } }],
      usage: { prompt_tokens: 222, completion_tokens: 9 },
    })
  })
  assert.deepEqual(link.models, ['writing', 'a-photo'])
  assert.equal(link.modelMetadata.writing.defaultReasoningEffort, 'low')
  assert.equal(link.modelMetadata['a-photo'].imageInput, true)
  const data = { credential: link.credential, confirm: true, model: 'writing', effort: 'high' }
  assert.ok((await call('edit', { ...data, model: 'private' })).error)
  assert.ok((await call('edit', { ...data, effort: 'extreme' })).error)
  assert.ok((await call('transcribe', { ...data, jpeg })).error)
  assert.equal((await call('edit', data)).usage.total, 231)
  assert.equal((await call('transcribe', { ...data, jpeg, model: 'a-photo' })).text, 'done')
  assert.equal(sent.length, 2)
  assert.equal(sent[0].reasoning_effort, 'high')
  assert.equal(sent[0].response_format.type, 'json_object')
  assert.equal(sent[1].response_format, undefined)
  assert.equal(sent[1].messages[1].content[0].image_url.url, 'data:image/jpeg;base64,' + jpeg)
})
