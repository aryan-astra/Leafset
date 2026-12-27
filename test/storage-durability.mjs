import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  // Load just the storage module in an empty profile. Keep the actual IndexedDB implementation.
  await page.route(host + '/storage-test', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Storage test</title>' }),
  )
  await page.goto(host + '/storage-test')
  const result = await page.evaluate(async () => {
    const transaction = IDBDatabase.prototype.transaction
    const durability = []
    let db
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args)
      db = this
      if (tx.mode === 'readwrite') durability.push(tx.durability)
      return tx
    }
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function () {
      IDBFactory.prototype.open = open
      throw new DOMException('Storage unavailable', 'UnknownError')
    }
    const { library, persist, persistMany, storedProject } = await import('/src/storage.ts')
    const { project } = await import('/src/project.ts')
    const sample = (name) => project(name, { 'main.tex': 'Test' }, 'main.tex')
    const a = sample('A')
    const b = sample('B')
    const outcome = (promise) =>
      promise.then(
        () => 'ok',
        (error) => error.name,
      )
    const unavailable = await outcome(library())
    const duplicate = await outcome(persistMany([a, { ...a, name: 'Another' }]))
    const invalid = await outcome(persistMany([b, { ...a, id: undefined }]))
    const initial = await library()
    const c = sample('C')
    await persist(c)
    const race = await Promise.all(
      ['First', 'Second'].map((name) => outcome(persist({ ...c, name, revision: 1 }))),
    )
    const winner = await storedProject(c.id)
    const d = sample('D')
    const stale = await outcome(persistMany([d, { ...c, revision: 1 }]))
    const clone = await outcome(persistMany([d, { ...winner, revision: 2, extra: () => {} }]))
    const rollback = await storedProject(d.id)
    db.close()
    const next = { ...winner, revision: 2 }
    const saving = persist(next)
    next.id = d.id
    const reopened = await outcome(saving)
    return {
      unavailable,
      duplicate,
      invalid,
      initial,
      race,
      stale,
      clone,
      rollback,
      reopened,
      durability,
      id: c.id,
    }
  })
  assert.equal(result.unavailable, 'UnknownError')
  assert.equal(result.duplicate, 'Error')
  assert.equal(result.invalid, 'Error')
  assert.deepEqual(result.initial, [])
  assert.deepEqual(result.race.sort(), ['Error', 'ok'])
  assert.equal(result.stale, 'Error')
  assert.equal(result.clone, 'DataCloneError')
  assert.equal(result.rollback, undefined)
  assert.equal(result.reopened, 'ok')
  assert.ok(result.durability.every((mode) => mode === 'strict'))
  await page.reload()
  const restored = await page.evaluate(async () => (await import('/src/storage.ts')).library())
  assert.deepEqual(
    restored.map(({ id, revision }) => [id, revision]),
    [[result.id, 2]],
  )
  await page.evaluate(() => {
    localStorage.setItem(
      'leafset.library',
      JSON.stringify({ provider: 'folder', account: crypto.randomUUID() }),
    )
  })
  await page.reload()
  const scoped = await page.evaluate(async (id) => {
    const { storedProject } = await import('/src/storage.ts')
    return [(await storedProject(id))?.revision, (await storedProject(id, true))?.revision]
  }, result.id)
  assert.deepEqual(scoped, [undefined, 2])
  const fallback = await page.evaluate(async (id) => {
    const { storedProject, persist } = await import('/src/storage.ts')
    const local = await storedProject(id, true)
    const put = IDBObjectStore.prototype.put
    let attempts = 0
    IDBObjectStore.prototype.put = function (value) {
      if (this.name !== 'projects') return put.call(this, value)
      attempts++
      if (value.preview) throw new DOMException('Test quota', 'QuotaExceededError')
      return put.call(this, value)
    }
    const preview = { pdf: new Blob(['PDF']), details: new Blob(['{}']) }
    const adding = persist({ ...local, revision: 0, preview })
    const flushed = await window.flushLeafsetProjects()
    const saved = await storedProject(id)
    await adding
    const stale = persist({ ...local, revision: 0 })
    const conflict = await window.flushLeafsetProjects()
    await stale.catch(() => {})
    return { flushed, source: saved.files[saved.main], preview: !!saved.preview, attempts, conflict }
  }, result.id)
  assert.deepEqual(fallback, {
    flushed: true,
    source: 'Test',
    preview: false,
    attempts: 2,
    conflict: false,
  })
  assert.deepEqual(errors, [])
  const download = await page.evaluate(async () => {
    const { download } = await import('/src/storage.ts')
    let message
    window.LeafsetAndroid = { postMessage: (data) => (message = JSON.parse(data)) }
    download('Safe/path?.zip', Uint8Array.of(0, 1, 255), 'application/zip')
    const { url, name, type } = message
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer())
    return { name, type, bytes: [...bytes] }
  })
  assert.deepEqual(download, { name: 'Safe-path-.zip', type: 'application/zip', bytes: [0, 1, 255] })
  console.log('Atomic batches, revision races, strict durability, closed connection and reload passed')
} finally {
  await browser.close()
}
