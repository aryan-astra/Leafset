import { chromium } from 'playwright'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
import { pack, unpack } from '../src/archive.ts'
const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const host = 'http://127.0.0.1:' + probe.address().port
process.env.LEAFSET_PORT = String(probe.address().port)
probe.close()
await once(probe, 'close')
Object.assign(process.env, {
  LEAFSET_STORAGE_ORIGIN: host,
  LEAFSET_STORAGE_KEY: randomBytes(32).toString('hex'),
  DROPBOX_CLIENT_ID: 'test-only',
  DROPBOX_CLIENT_SECRET: 'synthetic-private',
})
const services = {
  google: ['Google Drive', 'accounts.google.com', 'https://www.googleapis.com/auth/drive.file'],
  dropbox: [
    'Dropbox',
    'www.dropbox.com',
    'account_info.read files.metadata.read files.content.read files.content.write',
  ],
  onedrive: [
    'OneDrive',
    'login.microsoftonline.com',
    'offline_access https://graph.microsoft.com/Files.ReadWrite.AppFolder',
  ],
}
let provider, created, consents
const token = randomBytes(12).toString('hex')
const errors = [],
  files = new Map()
globalThis.fetch = async (url) => {
  if (
    [
      'https://api.dropboxapi.com/oauth2/token',
      'https://oauth2.googleapis.com/token',
      'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    ].includes(url)
  )
    return Response.json({ access_token: token, refresh_token: token + '-rt', expires_in: 3600 })
  if (url === 'https://api.dropboxapi.com/2/users/get_current_account')
    return Response.json({ account_id: 'synthetic-account' })
  if (url === 'https://www.googleapis.com/drive/v3/about?fields=user(permissionId)')
    return Response.json({ user: { permissionId: 'test-account' } })
  if (url.startsWith('https://graph.microsoft.com/v1.0/me/drive/special/approot?'))
    return Response.json({ parentReference: { driveId: 'test-account' } })
  throw Error('Unexpected server destination')
}
const { server } = await import('../server.mjs')
const browser = await chromium.launch({ channel: 'chrome' })
async function device(width) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' })
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('Test', { create: true })
  })
  await context.route('**/*', async (r) => {
    const req = r.request(),
      url = new URL(req.url())
    if (url.origin === host) {
      if (url.pathname === '/api/repository') return r.fulfill({ status: 404 })
      if (url.pathname === '/api/session')
        return r.fulfill({ json: { status: 'disconnected', sharing: false } })
      return r.continue()
    }
    if (url.host === services[provider][1]) {
      assert.equal(url.searchParams.get('scope'), services[provider][2])
      assert.equal(url.searchParams.get('redirect_uri'), host + '/api/storage/' + provider + '/callback')
      assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
      if (provider === 'google') assert.equal(url.searchParams.get('access_type'), 'offline')
      consents++
      const dest = new URL(url.searchParams.get('redirect_uri'))
      dest.searchParams.set('code', 'sample')
      dest.searchParams.set('state', url.searchParams.get('state'))
      return r.fulfill({
        contentType: 'text/html',
        body: '<script>location.replace(' + JSON.stringify(dest.href) + ')</script>',
      })
    }
    if (url.host === 'www.googleapis.com') {
      const headers = { 'access-control-allow-origin': host }
      assert.equal(req.headers().authorization, 'Bearer ' + token)
      if (url.pathname === '/drive/v3/files' && req.method() === 'POST') {
        assert.equal(req.postDataJSON().name, 'Leafset')
        assert.equal(created, false)
        created = true
        return r.fulfill({ headers, json: { id: 'private' } })
      }
      if (url.pathname === '/drive/v3/files') {
        if (url.searchParams.get('q').includes('leafsetLibrary'))
          return r.fulfill({
            headers,
            json: { files: created ? [{ id: 'private', shared: false }] : [] },
          })
        assert.ok(url.searchParams.get('q').includes("'private' in parents"))
        return r.fulfill({
          headers,
          json: { files: [...files].map(([name, data]) => ({ name, id: name, size: data.length })) },
        })
      }
      if (url.pathname === '/upload/drive/v3/files') {
        const boundary = req.headers()['content-type'].split('boundary=')[1]
        const parts = req
          .postDataBuffer()
          .toString('latin1')
          .split('--' + boundary)
        const meta = JSON.parse(parts[1].split('\r\n\r\n')[1])
        assert.deepEqual(meta.parents, ['private'])
        files.set(meta.name, Buffer.from(parts[2].slice(parts[2].indexOf('\r\n\r\n') + 4, -2), 'latin1'))
        return r.fulfill({ headers, json: { id: meta.name } })
      }
      if (url.searchParams.get('alt') === 'media')
        return r.fulfill({ headers, body: files.get(decodeURIComponent(url.pathname.split('/').pop())) })
    }
    if (url.host === 'graph.microsoft.com' || url.host === 'synthetic.1drv.com') {
      const headers = { 'access-control-allow-origin': host }
      if (url.host === 'synthetic.1drv.com') {
        assert.equal(req.headers().authorization, undefined)
        return r.fulfill({ headers, body: files.get(url.pathname.slice(1)) })
      }
      assert.equal(req.headers().authorization, 'Bearer ' + token)
      if (url.pathname.endsWith('/special/approot'))
        return r.fulfill({ headers, json: { id: 'private', folder: {} } })
      if (url.pathname.endsWith('/items/private/children'))
        return r.fulfill({
          headers,
          json: {
            value: [...files].map(([name, data]) => ({ name, id: name, file: {}, size: data.length })),
          },
        })
      if (req.method() === 'PUT') {
        const name = url.pathname.split('private:/')[1].split(':/content')[0]
        files.set(name, req.postDataBuffer())
        return r.fulfill({ headers, json: { id: name } })
      }
      return r.fulfill({
        headers,
        json: {
          '@microsoft.graph.downloadUrl': 'https://synthetic.1drv.com/' + url.pathname.split('/').pop(),
        },
      })
    }
    if (url.host === 'api.dropboxapi.com' || url.host === 'content.dropboxapi.com') {
      const headers = { 'access-control-allow-origin': host }
      assert.equal(req.headers().authorization, 'Bearer ' + token)
      if (url.pathname.endsWith('list_folder'))
        return r.fulfill({
          headers,
          json: {
            entries: [...files].map(([name, data]) => ({
              name,
              id: name,
              size: data.length,
              '.tag': 'file',
            })),
          },
        })
      const path = JSON.parse(req.headers()['dropbox-api-arg']).path.slice(1)
      if (url.pathname.endsWith('upload')) {
        files.set(path, req.postDataBuffer())
        return r.fulfill({ headers, json: { id: path } })
      }
      if (url.pathname.endsWith('download')) return r.fulfill({ headers, body: files.get(path) })
    }
    errors.push(url.host)
    return r.abort()
  })
  const p = await context.newPage()
  p.setDefaultTimeout(13000)
  p.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  const storage = async () => {
    await click('Settings')
    await p.locator('button.setting').filter({ hasText: 'Storage' }).click()
  }
  const done = async () => {
    await p.getByText(/^Last synced /).waitFor()
    assert.ok(await p.locator('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    assert.ok(
      !(await p.evaluate(
        (s) => JSON.stringify([localStorage, sessionStorage, document.cookie]).includes(s),
        token,
      )),
    )
  }
  const connect = async () => {
    if (width === 1366 && provider === 'google') {
      // Reproduce an outdated local server, then recover without reloading the tab.
      await p.route('**/api/storage/config', (r) => r.fulfill({ status: 403 }), { times: 1 })
      await storage()
      await click('Google Drive')
      await p.getByText(/Couldn’t reach the sign-in service/).waitFor()
      assert.equal(await p.locator('.manualBackup[open]').count(), 0)
      await click('Check again')
      const google = p.getByRole('button', { name: 'Google Drive', exact: true })
      await google.getByText('Connect', { exact: true }).waitFor()
      await context.route(
        'https://accounts.google.com/**',
        (r) => r.fulfill({ contentType: 'text/html', body: 'Waiting for consent' }),
        { times: 1 },
      )
      const popup = context.waitForEvent('page')
      await google.click()
      await (await popup).getByText('Waiting for consent').waitFor()
      await click('Cancel sign-in')
      await p.getByRole('button', { name: 'Cancel sign-in' }).waitFor({ state: 'hidden' })
      assert.equal(await p.evaluate(() => localStorage.getItem('leafset.library')), null)
      assert.equal(files.size, 0)
    } else {
      await storage()
    }
    await click(services[provider][0])
    await done()
  }
  await p.goto(host)
  await click('Continue locally')
  return { p, click, storage, connect, done }
}
try {
  for (provider of Object.keys(services)) {
    created = false
    consents = 0
    files.clear()
    for (const service of Object.keys(services)) {
      process.env[service.toUpperCase() + '_CLIENT_ID'] = provider === service ? 'test-only' : ''
      process.env[service.toUpperCase() + '_CLIENT_SECRET'] =
        provider === service ? 'synthetic-private' : ''
    }
    const a = await device(1366)
    await a.p.evaluate(() => {
      localStorage.leafsetTheme = 'hanami'
    })
    await a.click('Import')
    const chooser = a.p.waitForEvent('filechooser')
    await a.click('Overleaf, Prism or Leafset ZIP')
    await (
      await chooser
    ).setFiles({
      name: 'Synthetic.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(
        pack({
          'main.tex': '\\documentclass{article}\\begin{document}Example\\end{document}',
          'data.bin': Uint8Array.of(12, 0, 255),
        }),
      ),
    })
    await a.click('Open project')
    await a.click('Back to projects')
    await a.connect()
    assert.equal([...files.keys()].filter((n) => n.endsWith('.zip')).length, 0)
    await a.p.getByText('Copy local projects here').click()
    await a.p.locator('.localCopies input').check()
    await a.p.getByRole('button', { name: /Copy selected/ }).click()
    await a.p.getByText('Copied to this library.').waitFor()
    assert.equal([...files.keys()].filter((n) => n.endsWith('.zip')).length, 1)
    assert.deepEqual(
      unpack([...files].find(([n]) => n.endsWith('.zip'))[1])['data.bin'],
      new Uint8Array([12, 0, 255]),
    )
    await a.click('Close')
    await a.click('Settings')
    await a.click('Larger text')
    await a.p.locator('button.setting').filter({ hasText: 'Storage' }).click()
    await a.click('Sync now')
    await a.done()
    const b = await device(340)
    await b.connect()
    const state = await b.p.evaluate(async (provider) => {
      const { account } = JSON.parse(localStorage.getItem('leafset.library'))
      const scope = ':' + provider + ':' + account
      const list = await new Promise((resolve, reject) => {
        const db = indexedDB.open('leafset-v0' + scope)
        db.onsuccess = () => {
          const req = db.result.transaction('projects').objectStore('projects').getAll()
          req.onsuccess = () => resolve(req.result)
        }
        db.onerror = () => reject(db.error)
      })
      return {
        size: localStorage.getItem('fontSize' + scope),
        count: list.length,
        body: list[0]?.files['main.tex'],
      }
    }, provider)
    assert.equal(state.size, '13')
    assert.equal(await b.p.locator('html').getAttribute('data-theme'), 'hanami')
    assert.equal(state.count, 1)
    assert.match(state.body, /Example/)
    await b.click('Pause sync')
    await b.p.getByText('Sync paused').waitFor()
    await b.click('Resume sync')
    await b.done()
    await b.click('Disconnect and return to local')
    await b.p.getByText('Sync across devices').waitFor()
    assert.equal(await b.p.evaluate(() => localStorage.getItem('leafset.library')), null)
    await a.click('Disconnect and return to local')
    await a.p.getByText('Sync across devices').waitFor()
    assert.equal(consents, 2)
    await b.p.context().close()
    console.log(
      provider,
      'simulated consent, sync between desktop and mobile profiles, ZIP, settings, pause, resume and disconnect passed',
    )
    if (provider === 'dropbox') {
      await a.click('Google Drive')
      await a.click('Choose Google Drive folder')
      await a.done()
      await a.p.getByText('Copy local projects here').click()
      await a.p.locator('.localCopies input').check()
      await a.p.getByRole('button', { name: /Copy selected/ }).click()
      await a.p.getByText('Copied to this library.').waitFor()
      const count = await a.p.evaluate(async () => {
        const folder = await (await window.showDirectoryPicker()).getDirectoryHandle('Leafset')
        let count = 0
        for await (const name of folder.keys()) if (name.endsWith('.zip')) count++
        return count
      })
      assert.equal(count, 1)
      console.log('Synced folder fallback passed')
    }
    await a.p.context().close()
  }
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(errors)
  for (const c of browser.contexts())
    for (const page of c.pages()) console.error(await page.locator('dialog[open]').allInnerTexts())
  throw e
} finally {
  await browser.close()
  server.close()
}
