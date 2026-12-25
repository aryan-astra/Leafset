import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadChatGPT, planApprovals, planConfig, planModels, planResponse } from '../scripts/chatgpt.mjs'
import { effortParameters, modelMetadata } from '../scripts/modelMetadata.mjs'

const sdk = new URL('../.cache/siwc/packages/local/dist/', import.meta.url)
test('a paired tab cannot follow a plan switch, disconnect or cancelled sign-in', () => {
  let publish
  const approvals = planApprovals({ subscribe: (listener) => (publish = listener) })
  const first = { status: 'connected', sharing: true, profileId: 'first' }
  const second = { ...first, profileId: 'second' }
  for (const change of [
    second,
    { ...first, sharing: false },
    { status: 'connecting' },
    { status: 'disconnected' },
  ]) {
    publish(first)
    const approval = approvals.current(first)
    const pending = approvals.signal(approval)
    assert.equal(approvals.current(second), undefined)
    publish({ ...first })
    assert.equal(approvals.current(first), approval)
    publish(change)
    assert.ok(pending.aborted)
    assert.equal(approvals.signal(approval), undefined)
    publish(first)
    assert.notEqual(approvals.current(first), approval)
  }
})

test(
  'local ChatGPT registration sends a stable opaque host ID across restarts',
  { skip: !existsSync(new URL('index.js', sdk)) },
  async (t) => {
    const { createChatGPT } = await loadChatGPT()
    const storageDir = await mkdtemp(join(tmpdir(), 'leafset-host-'))
    t.after(() => rm(storageDir, { recursive: true, force: true }))
    const issuer = 'https://auth.openai.com'
    t.mock.method(globalThis, 'fetch', async (url) => {
      assert.equal(String(url), issuer + '/.well-known/openid-configuration')
      return Response.json({
        issuer,
        authorization_endpoint: issuer + '/authorize',
        token_endpoint: issuer + '/token',
        jwks_uri: issuer + '/keys',
      })
    })
    const requests = []
    for (let i = 0; i < 2; i++) {
      const client = createChatGPT({
        ...planConfig,
        storageDir,
        credentialEncryption: {
          id: 'test',
          isAvailable: () => true,
          encrypt: assert.fail,
          decrypt: assert.fail,
        },
        openBrowser: async (url) => {
          requests.push(new URL(url).searchParams)
          client.cancelSignIn()
        },
      })
      await assert.rejects(client.signIn(), { code: 'cancelled' })
    }
    assert.equal(requests.length, 2)
    for (const params of requests) {
      assert.equal(params.get('client_id'), 'dynamic_agent_client')
      assert.equal(params.get('agent_name_hint'), 'Leafset')
      assert.match(params.get('ext_agent_host_id'), /^urn:uuid:[a-f0-9-]{36}$/)
      assert.equal(params.get('ext_agent_host_id'), requests[0].get('ext_agent_host_id'))
      assert.equal(new URL(params.get('redirect_uri')).hostname, '127.0.0.1')
    }
  },
)

test(
  'pinned DevKit keeps the chosen effort through the actual streaming request',
  { skip: !existsSync(new URL('index.js', sdk)) },
  async (t) => {
    await loadChatGPT()
    const { listModels } = await import(new URL('models.js', sdk))
    const { streamResponse } = await import(new URL('responses.js', sdk))
    const sent = []
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      if (String(url).endsWith('/models'))
        return Response.json({
          models: [
            { ...listed, display_name: 'Selected', visibility: 'list', context_window: 8000 },
            { ...listed, slug: 'hidden', display_name: 'Hidden', visibility: 'hide' },
          ],
        })
      assert.equal(String(url), 'https://api.openai.com/v1/responses')
      sent.push(JSON.parse(options.body))
      return new Response(
        'data: {"type":"response.output_text.delta","delta":"done"}\n\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":120,"output_tokens":30,"output_tokens_details":{"reasoning_tokens":17},"private":"discard"}}}\n\n',
        { headers: { 'content-type': 'text/event-stream' } },
      )
    })
    const client = {
      listModels: ({ signal }) => listModels('synthetic', signal),
      streamResponse: (options) => streamResponse('synthetic', options, options.signal),
    }
    const signal = new AbortController().signal
    const models = await planModels(client, signal)
    assert.equal(models.length, 1)
    assert.deepEqual(models[0].reasoningEfforts, ['light', 'deep'])
    for (const effort of ['light', undefined]) {
      const result = await planResponse(
        client,
        { model: 'selected', effort },
        { input: 'sample' },
        signal,
      )
      assert.equal(result.text, 'done')
      assert.deepEqual(result.usage, {
        input: 120,
        output: 30,
        total: 150,
        reasoning: 17,
        contextWindow: 8000,
      })
    }
    assert.deepEqual(sent[0].reasoning, { effort: 'light' })
    assert.equal(Object.hasOwn(sent[1], 'reasoning'), false)
    assert.ok(sent.every((r) => r.store === false && r.stream === true && r.model === 'selected'))
  },
)

test('an authenticated but blocked plan explains how to recover without retrying', async () => {
  let attempts = 0
  const client = {
    listModels: async () => [listed],
    streamResponse: async () => {
      attempts++
      throw Object.assign(Error('private provider detail'), {
        code: 'subscription_sharing_usage_limit_exceeded',
      })
    },
  }
  const result = await planResponse(client, { model: 'selected' }, {})
  assert.match(result.error, /Connected App Limits/)
  assert.doesNotMatch(result.error, /private provider detail/)
  assert.equal(attempts, 1)
})

const listed = {
  slug: 'selected',
  displayName: 'Selected',
  supported_reasoning_levels: [
    { effort: 'light' },
    { effort: 'deep' },
    { effort: 'light' },
    null,
    'not a level',
  ],
  default_reasoning_level: 'light',
  extra: 'must not be sent to the browser',
}

test('plan picker only receives public model metadata and valid advertised levels', async () => {
  assert.deepEqual(await planModels({ listModels: async () => [listed] }), [
    {
      slug: 'selected',
      displayName: 'Selected',
      reasoningSupported: true,
      reasoningEfforts: ['light', 'deep'],
      defaultReasoningEffort: 'light',
    },
  ])
  assert.deepEqual(modelMetadata('OpenAI', { id: 'unknown' }), {})
  assert.deepEqual(effortParameters('OpenAI', 'light'), { reasoning: { effort: 'light' } })
  assert.deepEqual(effortParameters('OpenAI', undefined), {})
})

test('plan dispatch validates the exact pair and does not silently substitute or retry', async () => {
  const calls = []
  const client = {
    listModels: async () => [{ slug: 'other' }, listed],
    streamResponse: async (options) => {
      calls.push(options)
      return { text: options.input }
    },
  }
  const send = (model, effort, input = 'test') => planResponse(client, { model, effort }, { input })
  assert.match((await send('gone')).error, /unavailable/)
  assert.match((await send('selected', 'unsupported')).error, /effort/)
  assert.match((await send('other', 'deep')).error, /effort/)
  assert.equal(calls.length, 0)
  assert.equal((await send('selected', 'deep')).text, 'test')
  assert.equal(calls[0].effort, 'deep')
  assert.equal(calls[0].model, 'selected')
  assert.match((await send('selected', undefined, '  ')).error, /without returning text/)
  assert.equal(calls[1].effort, undefined)
  assert.equal(calls.length, 2)
})
