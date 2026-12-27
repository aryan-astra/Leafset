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
      assert.equal(JSON.parse(args).mode, 'add')
      assert.equal(JSON.parse(args).autorename, false)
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
  assert.match(
    (await cloud('cloud-read', { credential, id: '../another.zip' })).error,
    /Select a Leafset ZIP/,
  )
  const downloaded = await cloud('cloud-read', { credential, id: name })
  assert.equal(restore(Buffer.from(downloaded.bytes, 'base64'), name).files['main.tex'], 'example')
  await cloud('cloud-forget', { credential })
  assert.match((await cloud('cloud-list', { credential })).error, /expired/)
  assert.equal(calls.length, 5)
})

test('Dropbox retries verify the original without overwriting a different ZIP', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/list_folder')) return Response.json({ entries: [] })
    if (url.endsWith('/upload')) {
      assert.equal(JSON.parse(options.headers['Dropbox-API-Arg']).mode, 'add')
      return new Response(null, { status: 409 })
    }
    assert.ok(url.endsWith('/download'))
    return new Response(zip)
  })
  const { credential } = await cloud('cloud-connect', { provider: 'Dropbox', key })
  const data = { credential, name, bytes, confirm: true }
  assert.deepEqual(await cloud('cloud-save', data), { id: name })
  const changed = Buffer.from(backup(project('Other', { 'main.tex': 'changed' }, 'main.tex')))
  const result = await cloud('cloud-save', { ...data, bytes: changed.toString('base64') })
  assert.match(result.error, /different backup/)
  await cloud('cloud-forget', { credential })
})

test('Reject unknown backup services before using a credential', async () => {
  assert.match(
    (await cloud('cloud-connect', { provider: 'unsupported', key })).error,
    /supported cloud provider/,
  )
})
