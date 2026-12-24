import assert from 'node:assert/strict'
import test from 'node:test'
import { cloud } from '../scripts/cloud.mjs'
import { backup, restore } from '../src/backup.ts'
import { project } from '../src/project.ts'

const name = 'Leafset-Example Ç.zip'
const zip = Buffer.from(backup(project('Example', { 'main.tex': 'example' }, 'main.tex')))
const bytes = zip.toString('base64')
const key = 'mock-token-abcdefghijklmnop'

test('Dropbox ZIP upload, list pages, download and disconnect use an authorized app folder', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url)
    assert.equal(options.headers.Authorization, 'Bearer ' + key)
    if (url.endsWith('/list_folder')) {
      assert.equal(JSON.parse(options.body).path, '')
      return Response.json({ entries: [], has_more: true, cursor: 'next' })
    }
    if (url.endsWith('/list_folder/continue')) {
      assert.equal(JSON.parse(options.body).cursor, 'next')
      return Response.json({
        entries: [
          { '.tag': 'file', name, size: zip.length },
          { '.tag': 'file', name: 'another.zip', size: 10 },
        ],
      })
    }
    const args = options.headers['Dropbox-API-Arg']
    assert.match(args, /\\u00c7/)
    assert.equal(JSON.parse(args).path, '/' + name)
    if (url.endsWith('/upload')) {
      assert.equal(JSON.parse(args).mode, 'overwrite')
      assert.deepEqual(options.body, zip)
      return Response.json({ id: 'fake-file' })
    }
    assert.match(url, /content\.dropboxapi\.com\/2\/files\/download$/)
    return new Response(zip)
  })
  const { credential } = await cloud('cloud-connect', { provider: 'Dropbox', key })
  assert.ok(credential)
  const { nextPageToken } = await cloud('cloud-list', { credential })
  assert.equal(nextPageToken, 'next')
  const files = await cloud('cloud-list', { credential, page: nextPageToken })
  assert.deepEqual(files.files, [{ id: name, name, size: zip.length }])
  assert.match((await cloud('cloud-save', { credential, name, bytes })).error, /Confirm/)
  assert.deepEqual(await cloud('cloud-save', { credential, name, bytes, confirm: true }), {
    id: 'fake-file',
  })
  const downloaded = await cloud('cloud-read', { credential, id: name })
  assert.equal(restore(Buffer.from(downloaded.bytes, 'base64'), name).files['main.tex'], 'example')
  await cloud('cloud-forget', { credential })
  assert.match((await cloud('cloud-list', { credential })).error, /expired/)
  assert.equal(calls.length, 5)
})

test('OneDrive confines operations to its app folder and strips credentials from the download', async (t) => {
  const endpoint = 'https://graph.microsoft.com/v1.0/me/drive/items/app-id'
  let download = 'https://abc.files.1drv.com/mock-download'
  t.mock.method(globalThis, 'fetch', async (resource, options) => {
    const url = String(resource)
    if (url === download) {
      assert.equal(options.headers, undefined)
      return new Response(zip)
    }
    assert.equal(options.headers.Authorization, 'Bearer ' + key)
    if (url.endsWith('/special/approot')) return Response.json({ id: 'app-id', folder: {} })
    if (url.startsWith(endpoint + '/children?')) {
      const next = new URL(url).searchParams.get('$skiptoken')
      return Response.json(
        next
          ? { value: [{ name, size: zip.length, file: {} }] }
          : {
              value: [],
              '@odata.nextLink': 'https://graph.microsoft.com/example?$skiptoken=test-page',
            },
      )
    }
    assert.equal(url, endpoint + ':/' + encodeURIComponent(name) + ':/content')
    if (options.method === 'PUT') {
      assert.deepEqual(options.body, zip)
      return Response.json({ id: 'fake-file' })
    }
    return Response.redirect(download)
  })
  const { credential } = await cloud('cloud-connect', { provider: 'OneDrive', key })
  const { nextPageToken } = await cloud('cloud-list', { credential })
  assert.equal(nextPageToken, 'test-page')
  assert.deepEqual((await cloud('cloud-list', { credential, page: nextPageToken })).files, [
    { id: name, name, size: zip.length },
  ])
  assert.deepEqual(await cloud('cloud-save', { credential, name, bytes, confirm: true }), {
    id: 'fake-file',
  })
  assert.deepEqual(await cloud('cloud-read', { credential, id: name }), { bytes })
  assert.match(
    (await cloud('cloud-read', { credential, id: '../another.zip' })).error,
    /Select a Leafset ZIP/,
  )
  download = 'https://example.test/mock-download'
  assert.match(
    (await cloud('cloud-read', { credential, id: name })).error,
    /unexpected download address/,
  )
})
