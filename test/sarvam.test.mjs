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
test('Only user-approved clips, passages and pages reach their designated Sarvam endpoints', async (t) => {
  const calls = []
  const audio = Buffer.from('a short test audio example').toString('base64')
  const { credential } = await linked(t, (path, init) => {
    calls.push(path)
    if (init.body instanceof FormData) {
      assert.equal(init.headers['Content-Type'], undefined)
      assert.equal(init.body.get('context'), null)
      const file = init.body.get('file')
      if (path === '/doc-ai/v1/job/parse') {
        assert.equal(file.name, 'page.jpg')
        assert.equal(init.body.get('content_type'), 'mixed')
        return Response.json({ job_id: 'job-123', status: 'pending' })
      }
      assert.equal(file.name, 'clip.webm')
      assert.equal(init.body.get('mode'), path === '/v2/dictate' ? 'codemix' : 'verbatim')
      return Response.json({ transcript: 'rough', text: 'polished' })
    }
    if (path.endsWith('/status')) return Response.json({ status: 'completed' })
    if (path.endsWith('/results'))
      return Response.json({
        documents: [{ pages: [{ blocks: [{ text: 'heading' }, { text: 'body' }] }] }],
      })
    assert.ok(!init.body.includes('private'))
    return Response.json(
      path === '/translate' ? { translated_text: 'translation' } : { audios: [audio] },
    )
  })
  const run = (tool, params = {}) =>
    call('sarvam-tool', {
      tool,
      credential,
      confirm: true,
      language: 'en-IN',
      context: 'private',
      ...params,
    })
  for (const params of [
    { confirm: false, jpeg },
    { jpeg: 'not an image' },
    { credential: 'unknown', jpeg },
  ])
    assert.ok((await run('parse', params)).error)
  assert.ok((await run('dictate', { audio, mime: 'application/pdf' })).error)
  assert.ok((await run('speak', { text: 'x'.repeat(2001) })).error)
  assert.ok((await run('translate', { text: 'ok', source: 'en-IN' })).error)
  assert.ok((await run('https://invalid')).error)
  assert.equal(calls.length, 0)
  assert.equal((await run('dictate', { audio, mime: 'audio/webm' })).text, 'polished')
  assert.equal((await run('transcript', { audio, mime: 'audio/webm' })).text, 'rough')
  assert.equal((await run('speak', { text: 'Hello' })).audio, audio)
  assert.equal((await run('translate', { source: 'hi-IN', text: 'नमस्ते' })).text, 'translation')
  assert.equal((await run('parse', { jpeg })).text, 'heading\n\nbody')
  assert.deepEqual(calls, [
    '/v2/dictate',
    '/speech-to-text',
    '/text-to-speech',
    '/translate',
    '/doc-ai/v1/job/parse',
    '/doc-ai/v1/job/job-123/status',
    '/doc-ai/v1/job/job-123/results',
  ])
  await call('forget', { credential })
  assert.ok((await run('speak', { text: 'Hello' })).error)
})
test('Sarvam OCR cannot redirect an authenticated status check or repeat an upload', async (t) => {
  let count = 0
  const { credential } = await linked(t, () => {
    count++
    return Response.json({ job_id: '../wrong', status: 'pending' })
  })
  assert.match(
    (await call('sarvam-tool', { tool: 'parse', credential, language: 'indic', confirm: true, jpeg }))
      .error,
    /Invalid document job/,
  )
  assert.equal(count, 1)
})
