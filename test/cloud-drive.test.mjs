import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cloudDrive } from '../src/cloudDrive.ts'
for (const provider of ['google', 'dropbox', 'onedrive']) {
  test(provider + ' reads and writes only Leafset files with paged access and renewal', async (t) => {
    const account = provider.padEnd(43, 'a')
    const name = 'ls2-test.zip',
      file = { name, size: 2, id: 'file', file: {}, '.tag': 'file' }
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
      if (url.host === 'item.1drv.com') {
        assert.equal(options.headers, undefined)
        return new Response('PK')
      }
      assert.equal(options.credentials, 'omit')
      assert.equal(options.headers.Authorization, 'Bearer short' + grants)
      if (!reads++) return new Response(null, { status: 401 })
      if (options.body instanceof Blob) {
        const body = await options.body.text()
        assert.ok(body.includes('PK'))
        if (provider === 'google') assert.ok(body.includes('"parents":["root"]'))
        if (provider === 'onedrive') assert.ok(url.pathname.includes('root:/' + name))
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
          ? json({ entries: [file] })
          : json({ entries: [], has_more: true, cursor: 'next' })
      }
      if (url.pathname.endsWith('approot')) return json({ id: 'root', folder: {} })
      if (url.pathname.endsWith('/file'))
        return json({ '@microsoft.graph.downloadUrl': 'https://item.1drv.com/download' })
      return url.searchParams.has('next')
        ? json({ value: [file] })
        : json({ value: [], '@odata.nextLink': url.href + '&next=1' })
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
