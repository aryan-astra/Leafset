import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planModels, planResponse } from '../scripts/chatgpt.mjs'
import { effortParameters, modelMetadata } from '../scripts/modelMetadata.mjs'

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
