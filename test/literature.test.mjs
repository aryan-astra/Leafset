import { test } from 'node:test'
import assert from 'node:assert/strict'
import { onRequest } from '../functions/api/literature.js'
import { literature } from '../scripts/literature.mjs'

const origin = 'https://example.com'
const terms = { query: 'Synthetic & rows=500', provider: 'Crossref' }

test('Android contacts only the selected catalog without browser credentials or a referrer', async (t) => {
  globalThis.window = {}
  t.after(() => {
    delete globalThis.window
  })
  // Keep the other tests independent of this module's catalog rate limit.
  t.mock.method(Date, 'now', () => 10000)
  const outbound = t.mock.method(globalThis, 'fetch', () => Response.json({ message: { items: [] } }))
  assert.deepEqual(await literature(terms), { articles: [] })
  const [url, init] = outbound.mock.calls[0].arguments
  assert.equal(url.origin, 'https://api.crossref.org')
  assert.equal(url.searchParams.get('query.bibliographic'), terms.query)
  assert.equal(init.credentials, 'omit')
  assert.equal(init.referrerPolicy, 'no-referrer')
  assert.deepEqual(init.headers, {})
  assert.equal(init.redirect, 'manual')
})

function send(data, headers = {}) {
  return onRequest({
    request: new Request(origin + '/api/literature', {
      method: 'POST',
      headers: {
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        ...headers,
      },
      body: typeof data === 'string' ? data : JSON.stringify(data),
    }),
  })
}

test('Pages only forwards bounded same-origin catalog search submissions', async (t) => {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected catalog request'))
  assert.equal((await onRequest({ request: new Request(origin + '/api/literature') })).status, 405)
  for (const headers of [
    { origin: 'https://other.example.com' },
    { 'sec-fetch-site': 'cross-site' },
    { 'content-type': 'text/plain' },
  ])
    assert.equal((await send(terms, headers)).status, 403)
  for (const data of [
    'null',
    '{',
    ' '.repeat(2100) + JSON.stringify(terms),
    { ...terms, files: {} },
    { ...terms, query: ' ' },
    { ...terms, query: 'x'.repeat(181) },
    { ...terms, provider: 'https://example.com' },
  ])
    assert.equal((await send(data)).status, 400)
  assert.equal(outbound.mock.callCount(), 0)
})

test('Pages searches fixed catalogs, throttles bursts, limits responses and omits private headers', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const item = {
    title: ['Synthetic test'],
    author: [{ given: 'Test', family: 'Author' }],
    issued: { 'date-parts': [[2024]] },
    DOI: '10.1234/example',
  }
  const xml = '<feed><entry><title>Test</title></entry></feed>'
  const responses = [
    Response.json({ message: { items: [item] } }),
    new Response(xml),
    new Response('x'.repeat(1500001)),
    new Response('private diagnostics', { status: 503 }),
    Response.redirect('https://example.com/other', 302),
  ]
  const outbound = t.mock.method(globalThis, 'fetch', async () => responses.shift())
  const first = await send(terms, { cookie: 'synthetic=example' })
  assert.equal(first.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await first.json(), {
    articles: [
      { title: 'Synthetic test', authors: ['Test Author'], id: '10.1234/example', year: '2024' },
    ],
  })
  const [url, options] = outbound.mock.calls[0].arguments
  assert.equal(url.origin + url.pathname, 'https://api.crossref.org/works')
  assert.equal(url.searchParams.get('query.bibliographic'), terms.query)
  assert.equal(url.searchParams.get('rows'), '6')
  assert.equal(options.redirect, 'manual')
  assert.deepEqual(Object.keys(options.headers), ['User-Agent'])
  const arxiv = { ...terms, provider: 'arXiv' }
  assert.equal((await send(arxiv)).status, 429)
  now += 3200
  assert.deepEqual(await (await send(arxiv)).json(), { xml })
  const [query] = outbound.mock.calls[1].arguments
  assert.equal(query.origin + query.pathname, 'https://export.arxiv.org/api/query')
  assert.equal(query.searchParams.get('search_query'), 'all:' + terms.query)
  assert.equal(query.searchParams.get('max_results'), '6')
  for (const data of [terms, arxiv, terms]) {
    now += 3200
    const failure = await send(data)
    assert.equal(failure.status, 502)
    assert.doesNotMatch(await failure.text(), /private diagnostics/)
  }
})

test('Crossref keeps complete records without silently dropping authors or truncating titles', async (t) => {
  const now = Date.now() + 60000
  t.mock.method(Date, 'now', () => now)
  const item = {
    title: ['  Synthetic title  '],
    author: [{ given: 'Test', family: 'Author' }, { name: 'Test Group' }],
    issued: { 'date-parts': [[2024]] },
    DOI: '10.1234/test',
  }
  const items = [
    null,
    { ...item, author: {} },
    { ...item, author: [...item.author, {}] },
    { ...item, title: 'Synthetic title' },
    { ...item, author: [null] },
    item,
  ]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ message: { items } }))
  assert.deepEqual(await (await send(terms)).json(), {
    articles: [
      { title: 'Synthetic title', authors: ['Test Author', 'Test Group'], id: item.DOI, year: '2024' },
    ],
  })
})
