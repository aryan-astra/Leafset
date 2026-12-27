import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  envDir: false,
  cacheDir: '.cache/vite-catalog-test',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser
try {
  await server.listen()
  const origin = new URL(server.resolvedUrls.local[0]).origin
  browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
  const page = await browser.newPage()
  await page.route(origin + '/catalog-test', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Project catalog</title>' }),
  )
  await page.goto(origin + '/catalog-test')
  const result = await page.evaluate(async () => {
    const { project } = await import('/src/project.ts')
    const image = new Uint8Array(4 * 1024 * 1024).fill(29)
    const make = (name) => ({
      ...project(name, { 'paper.tex': 'Original', 'img/chart.bin': image }, 'paper.tex'),
      history: [{ main: 'paper.tex', files: { 'paper.tex': 'Checkpoint' }, date: 5, why: 'Test' }],
      preview: { pdf: new Blob(['%PDF-Synthetic']), details: new Blob(['{}']) },
      revision: 6,
    })
    const first = make('Older paper')
    const second = make('Newer paper')
    second.updated = first.updated + 100
    // Seed exactly the version 1 schema, before the catalog existed.
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('leafset-v0', 1)
      req.onupgradeneeded = () => {
        const store = req.result.createObjectStore('projects', { keyPath: 'id' })
        store.add(first)
        store.add(second)
      }
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        req.result.close()
        resolve()
      }
    })
    const { projectSummaries, loadProject, storedProject, persist, persistMany } =
      await import('/src/storage.ts')
    const result = {}
    // Failure while migrating must leave both source records and the old version in place.
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'catalog') throw new DOMException('Simulated quota', 'QuotaExceededError')
      return add.apply(this, args)
    }
    result.upgradeAborted = await projectSummaries().then(
      () => false,
      () => true,
    )
    IDBObjectStore.prototype.add = add
    result.oldVersion = await new Promise((resolve, reject) => {
      const req = indexedDB.open('leafset-v0')
      req.onsuccess = () => {
        const db = req.result
        const count = db.transaction('projects').objectStore('projects').count()
        count.onsuccess = () => {
          resolve([db.version, count.result])
          db.close()
        }
      }
      req.onerror = () => reject(req.error)
    })
    const reads = []
    for (const op of ['getAll', 'get']) {
      const impl = IDBObjectStore.prototype[op]
      IDBObjectStore.prototype[op] = function (...args) {
        if (this.name === 'projects') reads.push(op)
        return impl.apply(this, args)
      }
    }
    const items = await projectSummaries()
    result.names = items.map((p) => p.name)
    result.paths = items[0].paths
    result.catalogBytes = JSON.stringify(items).length
    result.listReads = reads.slice()
    const doc = await loadProject(items[0])
    result.openReads = reads.splice(0)
    result.intact = [
      doc.files['img/chart.bin'].length,
      doc.files['img/chart.bin'].at(-1),
      await doc.preview.pdf.text(),
      doc.history[0].files['paper.tex'],
    ]
    await persist({ ...doc, name: 'Renamed', revision: 7 })
    result.revisionReads = reads.slice()
    result.stale = await loadProject(items[0]).then(
      () => false,
      () => true,
    )
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'catalog') throw new DOMException('Simulated catalog error', 'UnknownError')
      return put.apply(this, args)
    }
    result.failed = await persist({ ...doc, name: 'Lost', revision: 8 }).then(
      () => false,
      () => true,
    )
    IDBObjectStore.prototype.put = put
    result.afterFailure = [(await storedProject(doc.id)).name, (await projectSummaries())[0].name]
    result.staleDelete = await persistMany(items, true).then(
      () => false,
      () => true,
    )
    result.afterStaleDelete = (await projectSummaries()).length
    await persistMany(await projectSummaries(), true)
    result.afterDelete = [(await projectSummaries()).length, !!(await storedProject(first.id))]
    return result
  })
  assert.equal(result.upgradeAborted, true)
  assert.deepEqual(result.oldVersion, [1, 2])
  assert.deepEqual(result.names, ['Newer paper', 'Older paper'])
  assert.deepEqual(result.paths, ['paper.tex', 'img/chart.bin'])
  assert.ok(result.catalogBytes < 1024)
  assert.deepEqual(result.listReads, [])
  assert.deepEqual(result.openReads, ['get'])
  assert.deepEqual(result.intact, [4194304, 29, '%PDF-Synthetic', 'Checkpoint'])
  assert.deepEqual(result.revisionReads, [])
  assert.equal(result.stale, true)
  assert.equal(result.failed, true)
  assert.deepEqual(result.afterFailure, ['Renamed', 'Renamed'])
  assert.equal(result.staleDelete, true)
  assert.equal(result.afterStaleDelete, 2)
  assert.deepEqual(result.afterDelete, [0, false])
  console.log(
    'Catalog migration, retry, atomic edits/deletes and lazy reads passed',
    result.catalogBytes,
  )
} finally {
  await browser?.close()
  await server.close()
}
