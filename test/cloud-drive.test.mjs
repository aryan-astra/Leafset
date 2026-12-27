import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cloudDrive } from '../src/cloudDrive.ts'
for (const provider of ['google', 'dropbox']) {
  test(provider + ' reads and writes only Leafset files with paged access and renewal', async (t) => {
    const account = provider.padEnd(43, 'a')
    const name = 'ls2-test.zip',
      file = { name, size: 2, id: 'file', '.tag': 'file' }
    let saved = false,
      reads = 0,
      grants = 0
    t.mock.method(globalThis, 'fetch', async (input, options) => {
      const url = new URL(input, 'https://leafset.example')
      const json = Response.json.bind(Response)
      if (url.pathname === '/api/storage/' + provider + '/access') {
        assert.equal(options.headers['x-account'], account)
        return json({ account, token: 'short' + ++grants, expires: Date.now() + 3600000 })
      }
      assert.equal(options.credentials, 'omit')
      assert.equal(options.headers.Authorization, 'Bearer short' + grants)
      if (!reads++) return new Response(null, { status: 401 })
      if (options.body instanceof Blob) {
        const body = await options.body.text()
        assert.ok(body.includes('PK'))
        if (provider === 'google') assert.ok(body.includes('"parents":["root"]'))
        if (provider === 'dropbox')
          assert.equal(JSON.parse(options.headers['Dropbox-API-Arg']).path, '/' + name)
        saved = true
        return json({ id: 'ok' })
      }
      if (provider === 'google') {
        if (url.searchParams.has('alt')) return new Response('PK')
        if (url.searchParams.get('q').includes('appProperties')) return json({ files: [{ id: 'root' }] })
        return url.searchParams.get('pageToken')
          ? json({ files: [file] })
          : json({ files: [{ name: 'private.txt' }], nextPageToken: 'next' })
      }
      if (provider === 'dropbox') {
        if (url.pathname.endsWith('download')) return new Response('PK')
        return url.pathname.endsWith('continue')
          ? json({ entries: [file], has_more: false })
          : json({ entries: [], has_more: true, cursor: 'next' })
      }
      assert.fail('Unexpected storage provider')
    })
    const drive = cloudDrive({ account, provider })
    const entries = await drive.list()
    assert.deepEqual(entries, [{ name, size: 2, id: 'file' }])
    assert.equal(grants, 2)
    await drive.put(name, new Uint8Array([80, 75]))
    assert.equal(saved, true)
    assert.deepEqual(await drive.read(file), new Uint8Array([80, 75]))
    await assert.rejects(drive.put('../x.zip', new Uint8Array()))
    await assert.rejects(drive.read({ ...file, size: 60e6 }))
  })
}

function mockListing(t, provider, respond) {
  const account = crypto.randomUUID().padEnd(43, 'x')
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input, 'https://leafset.example')
    if (url.pathname === '/api/storage/' + provider + '/access')
      return Response.json({ account, token: 'synthetic', expires: Date.now() + 3600000 })
    return Response.json(respond(url.searchParams, options))
  })
  return cloudDrive({ provider, account })
}

test('Google Drive searches every folder page before creating or choosing a library', async (t) => {
  let shared = false
  const drive = mockListing(t, 'google', (params, { method }) => {
    assert.notEqual(method, 'POST', 'an empty first page does not imply a missing folder')
    assert.match(params.get('fields'), /incompleteSearch/)
    assert.match(params.get('fields'), /nextPageToken/)
    const query = params.get('q')
    if (query.includes('leafsetLibrary')) {
      switch (params.get('pageToken')) {
        case null:
          return { files: [], nextPageToken: 'more' }
        case 'more':
          return { files: [{ id: 'first', shared: false }], nextPageToken: 'last' }
        case 'last':
          return { files: [{ id: 'second', shared }] }
        default:
          assert.fail('Unexpected folder page')
      }
    }
    assert.match(query, /'first' in parents or 'second' in parents/)
    return { files: [] }
  })
  assert.deepEqual(await drive.list(), [])
  shared = true
  await assert.rejects(drive.list(), /private/)
})

test('Google Drive rejects incomplete folder and file searches', async (t) => {
  let checkingFolders = true
  const drive = mockListing(t, 'google', (params, { method }) => {
    assert.notEqual(method, 'POST')
    if (params.get('q').includes('leafsetLibrary') && !checkingFolders)
      return { files: [{ id: 'root', shared: false }] }
    return { files: [], incompleteSearch: true }
  })
  await assert.rejects(drive.list(), /incomplete/)
  checkingFolders = false
  await assert.rejects(drive.list(), /incomplete/)
})

test('Dropbox rejects missing or repeated pagination cursors and incomplete entries', async (t) => {
  let result
  const drive = mockListing(t, 'dropbox', () => result)
  for (result of [
    { entries: [], has_more: true },
    { entries: [], has_more: true, cursor: 'same' },
    { entries: [] },
    { entries: [{ '.tag': 'file', name: 'ls2-test.zip', size: 100 }], has_more: false },
  ])
    await assert.rejects(drive.list(), /incomplete/)
})
