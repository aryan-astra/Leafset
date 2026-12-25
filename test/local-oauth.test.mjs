import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { localOAuth } from '../scripts/local-oauth.mjs'
import { storageAuth } from '../scripts/storage-auth.mjs'

test('local client registration is origin-specific, stays private and survives reload', async (t) => {
  const d = await mkdtemp(join(tmpdir(), 'leafset-oauth-'))
  t.after(() => rm(d, { recursive: true, force: true }))
  const dir = pathToFileURL(d + '/')
  const origin = 'http://127.0.0.1:4173'
  const config = (url = origin) => localOAuth(url, {}, dir)
  const providers = async () =>
    (await (await storageAuth(new Request(origin + '/api/storage/config'), await config())).json())
      .providers
  assert.deepEqual(await providers(), [])
  const file = new URL('google-drive.json', dir)
  await writeFile(
    file,
    JSON.stringify({
      web: {
        client_id: 'example.apps.googleusercontent.com',
        client_secret: 'synthetic-secret',
        redirect_uris: [origin + '/api/storage/google/callback'],
      },
    }),
  )
  assert.deepEqual(await providers(), ['google'])
  const key = await readFile(new URL('oauth.key', dir), 'utf8')
  assert.match(key, /^[a-f0-9]{64}$/)
  assert.equal((await config()).LEAFSET_STORAGE_KEY, key)
  assert.equal((await config('http://127.0.0.1:4199')).GOOGLE_CLIENT_ID, undefined)
  assert.deepEqual(await config('https://example.test'), {})
  await writeFile(
    new URL('oauth.env', dir),
    'DROPBOX_CLIENT_ID=test\nDROPBOX_CLIENT_SECRET=synthetic\nONEDRIVE_CLIENT_ID=test\nONEDRIVE_CLIENT_SECRET=synthetic\n',
  )
  assert.deepEqual(await providers(), ['google', 'dropbox', 'onedrive'])
  await writeFile(file, 'broken')
  assert.deepEqual(await providers(), ['dropbox', 'onedrive'])
})
