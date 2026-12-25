import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readStars, onRequestGet } from '../functions/api/repository.js'
test('Pages preserves zero stars and handles unavailable public repository metadata', async () => {
  assert.equal(await readStars(async () => Response.json({ stargazers_count: 0 })), 0)
  const modes = []
  assert.equal(
    await readStars(async (_, options) => {
      modes.push(options.redirect)
      return Response.redirect('https://example.org', 302)
    }),
    null,
  )
  assert.deepEqual(modes, ['manual', 'manual'])
  const fallback = async (slug) =>
    readStars(async (url) =>
      url.includes('api.github')
        ? new Response('', { status: 403 })
        : new Response(
            JSON.stringify({
              stargazerCount: 123,
              watcherCount: 2,
              stargazersPath: '/' + slug + '/stargazers',
            }),
          ),
    )
  assert.equal(await fallback('aryan-astra/Leafset'), 123)
  assert.equal(await fallback('other/project'), null)
  assert.equal(
    await readStars(async () => {
      throw Error('offline')
    }),
    null,
  )
})
test('Pages can serve a dated snapshot when the edge cannot reach GitHub', async (t) => {
  const stamp = '2026-01-01T00:00:00.000Z'
  const previous = globalThis.caches
  globalThis.caches = { default: { match: async () => null, put: async () => {} } }
  t.after(() => {
    if (previous === undefined) delete globalThis.caches
    else globalThis.caches = previous
  })
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 429 }))
  const response = await onRequestGet({
    request: new Request('https://example.com/api/repository'),
    waitUntil() {},
    env: {
      ASSETS: {
        fetch: async (url) =>
          url === 'https://example.com/repository.json'
            ? Response.json({ stars: 0, asOf: stamp })
            : new Response('', { status: 404 }),
      },
    },
  })
  assert.deepEqual(await response.json(), { slug: 'aryan-astra/Leafset', stars: 0, asOf: stamp })
})
