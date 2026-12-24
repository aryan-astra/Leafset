import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tokenUsage } from '../scripts/tokenUsage.mjs'
import { modelMetadata } from '../scripts/modelMetadata.mjs'

test('Claude adds cache reads and writes to fresh input once', () => {
  const meta = modelMetadata('Claude', { max_input_tokens: 10000 })
  const { usage } = tokenUsage(
    'Claude',
    {
      usage: {
        input_tokens: 20,
        cache_read_input_tokens: 60,
        cache_creation_input_tokens: 10,
        output_tokens: 5,
      },
    },
    meta,
  )
  assert.deepEqual(usage, {
    input: 90,
    output: 5,
    total: 95,
    cached: 60,
    cacheWrite: 10,
    inputLimit: 10000,
  })
})

test('Gemini separates thoughts from candidates and preserves provider totals', () => {
  const meta = modelMetadata('Gemini', { inputTokenLimit: 5000 })
  const { usage } = tokenUsage(
    'Gemini',
    {
      usageMetadata: {
        promptTokenCount: 120,
        candidatesTokenCount: 5,
        thoughtsTokenCount: 22,
        cachedContentTokenCount: 10,
        totalTokenCount: 148,
      },
    },
    meta,
  )
  assert.deepEqual(usage, {
    input: 120,
    output: 27,
    total: 148,
    cached: 10,
    reasoning: 22,
    inputLimit: 5000,
  })
})

test('compatible token details are subsets and absent fields stay absent', () => {
  const meta = modelMetadata('OpenRouter', { context_length: 64000 })
  const { usage } = tokenUsage(
    'OpenRouter',
    {
      usage: {
        prompt_tokens: 50,
        completion_tokens: 8,
        prompt_tokens_details: { cached_tokens: 7 },
        completion_tokens_details: { reasoning_tokens: 4 },
      },
    },
    meta,
  )
  assert.deepEqual(usage, {
    input: 50,
    output: 8,
    total: 58,
    cached: 7,
    reasoning: 4,
    contextWindow: 64000,
  })
  assert.deepEqual(tokenUsage('OpenAI', { usage: { output_tokens: 0, input_tokens: -1 } }), {
    usage: { output: 0 },
  })
  assert.deepEqual(
    tokenUsage('ChatGPT', { usage: { input_tokens: '42', total_tokens: NaN, extra: 'ignore' } }, meta),
    {},
  )
  assert.deepEqual(tokenUsage('Claude', {}, meta), {})
})
