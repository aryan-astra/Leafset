import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reconcile } from '../src/reconcile.ts'
import { project } from '../src/project.ts'
import { projectSummary } from '../src/librarySchema.ts'
import { encodeSync, decodeSync } from '../src/syncArchive.ts'

function fixture() {
  const files = new Map()
  const drive = {
    async put(name, bytes) {
      assert.ok(!files.has(name))
      files.set(name, bytes)
    },
    async read(entry) {
      return files.get(entry.name)
    },
  }
  function device() {
    const projects = [],
      cursors = {}
    let active
    const replica = {
      encode: encodeSync,
      decode: decodeSync,
      cursors,
      save() {},
      starred: () => false,
      busy: (id) => active === id,
      async store(p) {
        const i = projects.findIndex((x) => x.id === p.id)
        if (i >= 0) projects[i] = p
        else projects.push(p)
      },
    }
    return {
      projects,
      focus: (id) => (active = id),
      edit(text) {
        projects[0].files['main.tex'] = text
        projects[0].revision++
      },
      sync(options = {}, rows = projects) {
        return reconcile(
          drive,
          [...files.keys()].reverse().map((name) => ({ name })),
          rows,
          { ...replica, ...options },
        )
      },
    }
  }
  const a = device(),
    b = device()
  a.projects.push(project('Paper', { 'main.tex': 'start' }, 'main.tex'))
  return { a, b, device, files, drive }
}
test('sync loads only changed documents and rejects stale catalog entries', async () => {
  const { a, b, files } = fixture()
  a.projects.push(project('Second', { 'main.tex': 'unchanged' }, 'main.tex'))
  await a.sync()
  await b.sync()
  const reads = []
  const sync = (rows = a.projects.map(projectSummary)) =>
    a.sync(
      {
        async load(row) {
          reads.push(row.id)
          return a.projects.find((p) => p.id === row.id)
        },
      },
      rows,
    )
  assert.equal((await sync()).sent, 0)
  assert.deepEqual(reads, [])
  a.edit('saved')
  const stale = a.projects.map(projectSummary)
  a.edit('saved again')
  assert.match((await sync(stale)).error, /changed while syncing/)
  assert.equal(files.size, 2)
  assert.equal((await sync()).sent, 1)
  const id = a.projects[0].id
  assert.deepEqual(reads, [id, id])
  await b.sync()
  const peer = b.projects.find((p) => p.id === id)
  assert.equal(peer.files['main.tex'], 'saved again')
  peer.files['main.tex'] = 'from device'
  peer.revision++
  await b.sync()
  assert.equal((await sync()).pulled, 1)
  assert.deepEqual(reads, [id, id, id])
  assert.equal(a.projects[0].history[0].files['main.tex'], 'saved again')
  assert.equal(a.projects[0].files['main.tex'], 'from device')
})
test('two devices converge without rewriting identical changes or an open editor', async () => {
  const { a, b, files } = fixture()
  await a.sync()
  assert.equal((await b.sync()).pulled, 1)
  assert.equal(a.projects[0].id, b.projects[0].id)
  b.focus(b.projects[0].id)
  a.edit('next')
  await a.sync()
  a.edit('newest')
  await a.sync()
  assert.equal((await b.sync()).pending, 1)
  assert.equal(b.projects[0].files['main.tex'], 'start')
  b.focus()
  assert.equal((await b.sync()).pulled, 1)
  assert.equal(b.projects[0].files['main.tex'], 'newest')
  assert.equal(b.projects[0].history[0].files['main.tex'], 'start')
  b.edit('newest')
  await b.sync()
  await a.sync()
  assert.equal(files.size, 3)
  b.projects.length = 0
  await b.sync()
  assert.equal(b.projects.length, 0)
  assert.equal(files.size, 3)
})
test('concurrent offline edits are preserved as independent branches', async () => {
  const { a, b, device, files } = fixture()
  await a.sync()
  await b.sync()
  a.edit('one')
  b.edit('two')
  await a.sync()
  assert.equal((await b.sync()).conflicts, 1)
  await a.sync()
  const c = device()
  await c.sync()
  for (const d of [a, b, c]) {
    await d.sync()
    assert.deepEqual(d.projects.map((p) => p.files['main.tex']).sort(), ['one', 'two'])
  }
  assert.equal(files.size, 3)
  a.edit('three')
  await a.sync()
  await b.sync()
  await c.sync()
  for (const d of [a, b, c])
    assert.deepEqual(d.projects.map((p) => p.files['main.tex']).sort(), ['three', 'two'])
  assert.equal(b.projects.filter((p) => p.name.endsWith(' (conflict)')).length, 1)
})
test('a matching filename alone cannot acknowledge an interrupted upload', async () => {
  const { a, b, drive, files } = fixture()
  const put = drive.put
  drive.put = async (name) => {
    files.set(name, new Uint8Array())
    throw Error('Interrupted write')
  }
  assert.ok((await a.sync()).error)
  drive.put = put
  assert.ok((await a.sync()).error)
  files.clear()
  assert.equal((await a.sync()).sent, 1)
  assert.equal((await b.sync()).pulled, 1)
  assert.equal(b.projects[0].files['main.tex'], 'start')
})
test('a lost upload acknowledgment can be recovered without rewriting a verified ZIP', async () => {
  const { a, b, drive, files } = fixture()
  const put = drive.put
  drive.put = async (name, bytes) => {
    await put(name, bytes)
    throw Error('Connection lost')
  }
  assert.ok((await a.sync()).error)
  drive.put = put
  const retry = await a.sync()
  assert.equal(retry.error, undefined)
  assert.equal(retry.sent, 0)
  assert.equal(files.size, 1)
  assert.equal((await b.sync()).pulled, 1)
})
test('a damaged remote revision never replaces the local source', async () => {
  const { a, b, files } = fixture()
  await a.sync()
  await b.sync()
  a.edit('two')
  await a.sync()
  files.set([...files.keys()].at(-1), new Uint8Array([0, 1]))
  assert.ok((await b.sync()).error)
  assert.equal(b.projects[0].files['main.tex'], 'start')
})
test('a stale listing cannot restore an older head as a second project', async () => {
  const { a, files } = fixture()
  await a.sync()
  a.edit('newest')
  await a.sync()
  const [name, bytes] = [...files].at(-1)
  files.delete(name)
  const stale = await a.sync()
  assert.match(stale.error, /missing/i)
  assert.equal(stale.pulled, 0)
  assert.equal(a.projects.length, 1)
  files.set(name, bytes)
  assert.equal((await a.sync()).error, undefined)
  assert.equal(a.projects[0].files['main.tex'], 'newest')
})
test('local conflict labels never trigger a new upload or rename a remote branch', async () => {
  const { a, b, files } = fixture()
  await a.sync()
  await b.sync()
  a.edit('A')
  b.edit('B')
  await a.sync()
  await b.sync()
  const conflict = b.projects.find((p) => p.name.endsWith(' (conflict)'))
  assert.ok(conflict)
  conflict.revision++
  assert.equal((await b.sync()).sent, 0)
  assert.equal(files.size, 3)
  conflict.files[conflict.main] = 'changed on B'
  conflict.revision++
  assert.equal((await b.sync()).sent, 1)
  await a.sync()
  assert.equal(a.projects[0].files['main.tex'], 'changed on B')
  assert.equal(a.projects[0].name, 'Paper')
})
test('duplicate filenames can recover through a verified copy', async () => {
  const { a, drive, files } = fixture()
  await a.sync()
  const [name, bytes] = [...files][0]
  drive.read = async (entry) => (entry.id === 'valid' ? bytes : new Uint8Array())
  const saved = []
  const result = await reconcile(
    drive,
    [
      { id: 'valid', name },
      { id: 'damaged', name },
    ],
    [],
    {
      cursors: {},
      decode: decodeSync,
      busy: () => false,
      save() {},
      store: async (p) => saved.push(p),
    },
  )
  assert.equal(result.error, undefined)
  assert.equal(saved[0].files['main.tex'], 'start')
})
test('pausing mid-archive stops remaining work and leaves changes available to retry', async () => {
  const { a, b, files } = fixture()
  a.projects.push(project('Second', { 'main.tex': 'More' }, 'main.tex'))
  const upload = new AbortController()
  let encoded = 0
  await assert.rejects(
    a.sync({
      signal: upload.signal,
      async encode(...args) {
        encoded++
        upload.abort()
        return encodeSync(...args)
      },
    }),
    { name: 'AbortError' },
  )
  assert.equal(encoded, 1)
  assert.equal(files.size, 0)
  assert.equal((await a.sync()).sent, 2)
  const download = new AbortController()
  await assert.rejects(
    b.sync({
      signal: download.signal,
      async decode(...args) {
        download.abort()
        return decodeSync(...args)
      },
    }),
    { name: 'AbortError' },
  )
  assert.equal(b.projects.length, 0)
  assert.equal((await b.sync()).pulled, 2)
})
