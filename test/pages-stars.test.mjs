import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readStars } from '../functions/api/repository.js'
test('Pages preserves zero stars and handles unavailable public repository metadata', async () => {
  assert.equal(await readStars(async () => Response.json({ stargazers_count: 0 })), 0)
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
