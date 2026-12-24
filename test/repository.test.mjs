import test from 'node:test'
import assert from 'node:assert/strict'
import { starCounter } from '../scripts/repository.mjs'

test('GitHub star totals include zero, share requests, and preserve the last good value', async (t) => {
  let time = 100
  t.mock.method(Date, 'now', () => time)
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/test/Leafset')
    assert.equal(options.headers.Authorization, undefined)
    requests++
    if (requests === 3) throw Error('Offline')
    return Response.json({ stargazers_count: requests === 1 ? 0 : 3912 })
  })
  const read = starCounter('test/Leafset')
  const a = await Promise.all([read(), read()])
  assert.equal(a[0].stars, 0)
  assert.equal(requests, 1)
  time += 610000
  assert.equal((await read()).stars, 3912)
  time += 610000
  assert.equal((await read()).stars, 3912)
  assert.equal(requests, 3)
})
