import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { connection, callback } from '../scripts/connections.mjs'
const host = '127.0.0.1:4173'
const call = (route, data) =>
  connection(route, data, undefined, host, { instructions: 'review', input: 'draft' })
test('Photo transcription requires an explicit key route and sends only the chosen image', async (t) => {
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/models'))
      return Response.json({
        data: [{ id: 'vision' }, { id: 'text', input_modalities: ['text'] }],
        models: [{ name: 'models/vision', supportedGenerationMethods: ['generateContent'] }],
      })
    sent.push(JSON.parse(options.body))
    return Response.json({
      content: [{ type: 'text', text: 'a=b' }],
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'a=b' }] }],
      candidates: [{ content: { parts: [{ text: 'a=b' }] } }],
    })
  })
  const jpeg = Buffer.from([255, 216, 255, ...Array(24).fill(1), 255, 217]).toString('base64')
  for (const provider of ['Claude', 'Gemini', 'OpenAI', 'Groq']) {
    const { credential } = await call('add-key', { provider, key: randomUUID() })
    const data = {
      credential,
      model: 'vision',
      jpeg,
      confirm: true,
      target: 'private source',
      context: { conversation: 'private conversation' },
    }
    assert.ok((await call('transcribe', { ...data, confirm: false })).error)
    assert.ok((await call('transcribe', { ...data, jpeg: 'https://example.test' })).error)
    if (provider !== 'Gemini') assert.ok((await call('transcribe', { ...data, model: 'text' })).error)
    const result = await call('transcribe', data)
    if (provider === 'Groq') assert.ok(result.error)
    else assert.equal(result.text, 'a=b')
  }
  assert.equal(sent.length, 3)
  assert.equal(sent[0].messages[0].content[0].source.data, jpeg)
  assert.equal(sent[1].contents[0].parts[0].inlineData.data, jpeg)
  assert.equal(sent[1].generationConfig, undefined)
  assert.equal(sent[2].input[0].content[1].image_url, 'data:image/jpeg;base64,' + jpeg)
  assert.doesNotMatch(JSON.stringify(sent), /private|draft/)
})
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
    assert.deepEqual(result.models, ['sample'])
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
    if (url.endsWith('/api/show')) {
      assert.deepEqual(JSON.parse(o.body), { model: 'example/local:latest' })
      return Response.json({ thinking: { values: [true, false], default: true } })
    }
    if (url.endsWith('/api/v1/models'))
      return Response.json({
        models: [
          {
            type: 'llm',
            key: 'example/local',
            loaded_instances: [{ id: 'example/local:latest' }],
            capabilities: {
              reasoning: { allowed_options: ['low', 'medium', 'high'], default: 'medium' },
            },
          },
        ],
      })
    if (url.endsWith('/models'))
      return Response.json({
        data: [
          { id: 'example/local:latest' },
          ...(url.includes(':11434') ? [{ id: 'example:cloud' }] : []),
        ],
      })
    const { model, response_format, reasoning_effort } = JSON.parse(o.body)
    assert.equal(model, 'example/local:latest')
    assert.equal(reasoning_effort, url.includes(':11434') ? 'none' : 'low')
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
    const local = provider === 'Ollama'
    assert.deepEqual(result.modelMetadata['example/local:latest'], {
      reasoningSupported: true,
      reasoningEfforts: local ? ['on', 'off'] : ['low', 'medium', 'high'],
      defaultReasoningEffort: local ? 'on' : 'medium',
    })
    const options = { credential: result.credential, confirm: true, effort: local ? 'off' : 'low' }
    assert.ok((await call('ask', { ...options, model: 'example:cloud' })).error)
    assert.equal((await call('ask', { ...options, model: 'example/local:latest' })).text, 'answer')
  }
  assert.deepEqual(requests, [
    'http://127.0.0.1:11434/v1/models',
    'http://127.0.0.1:11434/api/show',
    'http://127.0.0.1:11434/v1/chat/completions',
    'http://127.0.0.1:1234/v1/models',
    'http://127.0.0.1:1234/api/v1/models',
    'http://127.0.0.1:1234/v1/chat/completions',
  ])
})

test('Local chat can emit a typed workspace proposal while source edits keep their own format', async (t) => {
  const schemas = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/models')) return Response.json({ data: [{ id: 'on-device' }] })
    if (url.endsWith('/api/show')) return Response.json({})
    schemas.push(JSON.parse(options.body).response_format.json_schema.schema.properties)
    return Response.json({ choices: [{ message: { content: 'answer' } }] })
  })
  const { credential } = await call('add-key', { provider: 'Ollama' })
  for (const route of ['ask', 'edit'])
    await call(route, { credential, confirm: true, model: 'on-device', workspace: true })
  assert.ok(schemas[0].action.properties.type.enum.includes('pdf_batch'))
  assert.equal(schemas[1].action, undefined)
})

test('custom chat endpoints only receive explicitly supported reasoning levels', async (t) => {
  const { modelMetadata, effortParameters } = await import('../scripts/modelMetadata.mjs')
  const { complete } = await import('../scripts/providers.mjs')
  const provider = 'Compatible'
  const selected = modelMetadata(provider, { reasoning_efforts: ['quiet', 'thorough'] })
  assert.deepEqual(selected.reasoningEfforts, ['quiet', 'thorough'])
  assert.deepEqual(modelMetadata(provider, { reasoning: true }), {})
  const link = { provider, discovery: { modelMetadata: { sample: selected } } }
  const sent = []
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    sent.push(JSON.parse(options.body))
    return Response.json({ choices: [{ message: { content: 'Response' } }] })
  })
  await assert.rejects(
    complete(link, 'sample', 'instructions', 'hello', undefined, 'high'),
    /unavailable/,
  )
  assert.equal(sent.length, 0)
  assert.deepEqual(effortParameters(provider, 'quiet'), { reasoning_effort: 'quiet' })
  await complete(link, 'sample', 'instructions', 'hello', undefined, 'quiet')
  assert.equal(sent[0].reasoning_effort, 'quiet')
})

test('Generation sends only a catalog-supported effort using each provider’s request format', async (t) => {
  const catalogs = {
    'openrouter.ai': {
      data: [
        {
          id: 'example/reasoning',
          name: 'Example',
          reasoning: {
            supported_efforts: ['high', 'low', 'none', 'high', { bad: true }],
            default_effort: 'high',
            mandatory: true,
          },
        },
        { id: 'example/text', supported_parameters: ['reasoning'] },
        { id: 'example/batch', endpoints: ['/api/v1/batches'] },
        { id: 'example/image-input', architecture: { input_modalities: ['image'] } },
      ],
    },
    'api.anthropic.com': {
      data: [
        {
          id: 'example/reasoning',
          display_name: 'Example',
          capabilities: {
            effort: {
              supported: true,
              low: { supported: true },
              high: { supported: true },
              max: { supported: false },
            },
          },
        },
      ],
    },
    'api.deepseek.com': {
      data: [
        {
          id: 'example/reasoning',
          name: 'Example',
          effort: { supported_levels: ['low', 'high'], default_level: 'high' },
        },
      ],
    },
    'api.grok.com': {
      models: [
        {
          id: 'example/reasoning',
          name: 'Example',
          capabilities: { reasoning_effort: ['low', 'high'], default_reasoning_effort: 'high' },
        },
      ],
    },
  }
  const posts = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { hostname, pathname } = new URL(url)
    if (options.method === 'GET') {
      if (pathname.endsWith('/key')) return Response.json({ data: { label: 'Synthetic key' } })
      return Response.json(catalogs[hostname])
    }
    const { model, messages, system, max_tokens, ...effortFields } = JSON.parse(options.body)
    assert.equal(messages.at(-1).content, 'draft')
    posts.push({ model, effortFields })
    return Response.json({
      choices: [{ message: { content: 'answer' } }],
      content: [{ type: 'text', text: 'answer' }],
    })
  })
  for (const [provider, expected] of [
    [
      'OpenRouter',
      { reasoning: { effort: 'low', enabled: true }, provider: { require_parameters: true } },
    ],
    ['Claude', { output_config: { effort: 'low' } }],
    ['DeepSeek', { reasoning_effort: 'low', thinking: { type: 'enabled' } }],
    ['Grok', { reasoning_effort: 'low' }],
  ]) {
    const key = randomUUID()
    const result = await call('add-key', { provider, key })
    assert.ok(result.credential, result.error)
    const { credential } = result
    const model = 'example/reasoning'
    assert.deepEqual(result.models, provider === 'OpenRouter' ? [model, 'example/text'] : [model])
    const details = result.modelMetadata[model]
    assert.equal(details.displayName, 'Example')
    assert.deepEqual([...details.reasoningEfforts].sort(), ['high', 'low'])
    if (provider !== 'Claude') assert.equal(details.defaultReasoningEffort, 'high')
    const data = { model, credential, confirm: true }
    const before = posts.length
    for (const invalid of ['none', null, {}, 'LOW'])
      assert.match((await call('ask', { ...data, effort: invalid })).error, /unavailable/)
    assert.match(
      (await call('ask', { ...data, model: 'example/text', effort: 'low' })).error,
      /unavailable/,
    )
    assert.equal(posts.length, before)
    assert.equal((await call('ask', { ...data, effort: 'low' })).text, 'answer')
    assert.deepEqual(posts.at(-1), { model, effortFields: expected })
    assert.equal((await call('edit', data)).text, 'answer')
    assert.deepEqual(posts.at(-1), { model, effortFields: {} })
    assert.equal((await call('ask', { ...data, model: 'example/manual' })).text, 'answer')
    assert.deepEqual(posts.at(-1), { model: 'example/manual', effortFields: {} })
  }
  const { credential } = await call('add-key', { provider: 'OpenRouter', key: randomUUID() })
  catalogs['openrouter.ai'].data[0].reasoning.supported_efforts = ['high', 'xhigh']
  const refreshed = await call('check-key', { credential })
  assert.deepEqual(refreshed.modelMetadata['example/reasoning'].reasoningEfforts, ['high', 'xhigh'])
  assert.deepEqual((await call('restore-links', { credentials: [credential] })).links, [refreshed])
  assert.match(
    (await call('ask', { model: 'example/reasoning', credential, confirm: true, effort: 'low' })).error,
    /unavailable/,
  )
})

test('Missing local model metadata keeps default generation available', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname } = new URL(url)
    if (pathname.startsWith('/api/')) return new Response(null, { status: 404 })
    if (pathname === '/v1/models') return Response.json({ data: [{ id: 'example/local' }] })
    assert.equal(Object.hasOwn(JSON.parse(options.body), 'reasoning_effort'), false)
    return Response.json({ choices: [{ message: { content: 'answer' } }] })
  })
  for (const provider of ['Ollama', 'LM Studio']) {
    const result = await call('add-key', { provider })
    assert.ok(result.credential, result.error)
    assert.deepEqual(result.models, ['example/local'])
    assert.deepEqual(result.modelMetadata['example/local'], {})
    const options = { credential: result.credential, confirm: true, model: 'example/local' }
    const before = fetch.mock.callCount()
    assert.match((await call('ask', { ...options, effort: 'high' })).error, /unavailable/)
    assert.equal(fetch.mock.callCount(), before)
    assert.equal((await call('ask', options)).text, 'answer')
  }
})
test('Opening the picker updates a stale catalog without renewing account access', async (t) => {
  let now = Date.now(),
    model = 'original',
    status = 200
  t.mock.method(Date, 'now', () => now)
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    status === 200 ? Response.json({ data: [{ id: model }] }) : new Response(null, { status }),
  )
  const linked = await call('add-key', { provider: 'OpenAI', key: randomUUID() })
  const open = async () =>
    (await call('restore-links', { credentials: [linked.credential], refreshProvider: 'OpenAI' }))
      .links[0]
  assert.deepEqual(await open(), linked)
  assert.equal(fetch.mock.callCount(), 1)
  now += 61000
  model = 'new-model'
  const refreshed = await open()
  assert.deepEqual(refreshed.models, [model])
  assert.equal(linked.expires, refreshed.expires)
  now += 61000
  status = 503
  assert.deepEqual(await open(), refreshed)
  now += 61000
  status = 401
  assert.equal(await open(), undefined)
})
