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
const token = randomBytes(12).toString('hex')
const errors = [],
  files = new Map()
globalThis.fetch = async (url) => {
  if (url === 'https://api.dropboxapi.com/oauth2/token')
    return Response.json({ access_token: token, refresh_token: token + '-rt', expires_in: 3600 })
  if (url === 'https://api.dropboxapi.com/2/users/get_current_account')
    return Response.json({ account_id: 'synthetic-account' })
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
    if (url.host === 'www.dropbox.com') {
      const dest = new URL(url.searchParams.get('redirect_uri'))
      dest.searchParams.set('code', 'sample')
      dest.searchParams.set('state', url.searchParams.get('state'))
      return r.fulfill({
        contentType: 'text/html',
        body: '<script>location.replace(' + JSON.stringify(dest.href) + ')</script>',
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
    await storage()
    await click('Dropbox')
    await done()
  }
  await p.goto(host)
  await click('Continue locally')
  return { p, click, storage, connect, done }
}
try {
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
  const state = await b.p.evaluate(async () => {
    const { account } = JSON.parse(localStorage.getItem('leafset.library'))
    const scope = ':dropbox:' + account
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
  })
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
  assert.deepEqual(errors, [])
  console.log(
    'Two browser profiles, simulated Dropbox consent, file and preference sync, local isolation, pause, disconnect and a real browser folder passed.',
  )
} catch (e) {
  console.error(errors)
  for (const c of browser.contexts())
    for (const page of c.pages()) console.error(await page.locator('dialog[open]').allInnerTexts())
  throw e
} finally {
  await browser.close()
  server.close()
}
