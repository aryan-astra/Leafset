import assert from 'node:assert/strict'
import test from 'node:test'
import { onDevice } from '../src/routing.ts'

const job = { request: 'Summarize.', target: 'Synthetic text.', file: 'test.tex', context: {} }

test('on-device requests never download or fall back to a provider', async (t) => {
  const create = t.mock.fn()
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'))
  globalThis.window = {}
  t.after(() => delete globalThis.window)
  for (const [status, message] of [
    [undefined, /does not support/],
    ['unavailable', /unavailable/],
    ['downloadable', /not installed/],
    ['downloading', /downloading/],
  ]) {
    window.LanguageModel = status && { availability: async () => status, create }
    await assert.rejects(onDevice(job, new AbortController().signal), message)
  }
  assert.equal(create.mock.callCount(), 0)
  assert.equal(network.mock.callCount(), 0)
})

test('cancellation discards late results and releases browser sessions', async (t) => {
  t.after(() => delete globalThis.window)
  for (const phase of ['create', 'prompt']) {
    const controller = new AbortController()
    const destroy = t.mock.fn()
    const prompt = t.mock.fn(async () => {
      controller.abort()
      return 'Too late.'
    })
    globalThis.window = {
      LanguageModel: {
        availability: async () => 'available',
        create: async () => {
          if (phase === 'create') controller.abort()
          return { prompt, destroy }
        },
      },
    }
    await assert.rejects(onDevice(job, controller.signal), { name: 'AbortError' })
    assert.equal(prompt.mock.callCount(), phase === 'create' ? 0 : 1)
    assert.equal(destroy.mock.callCount(), 1)
  }
})
