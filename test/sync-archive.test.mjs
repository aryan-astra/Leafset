import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeSync, decodeSync, initialVersion } from '../src/syncArchive.ts'
import { project } from '../src/project.ts'
import { unpack } from '../src/archive.ts'
test('500 files survive a sync ZIP including its private manifest', async () => {
  const files = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [i + '.tex', 'hello']))
  const p = project('Full', files, '100.tex')
  const { bytes, version } = await encodeSync(p, p.id, initialVersion, false)
  const { project: result } = await decodeSync(bytes, p.id, initialVersion, version)
  assert.deepEqual(result.files, p.files)
  assert.equal(result.main, p.main)
  assert.throws(() => unpack(bytes), /500/)
})
test('sync ZIP preserves sources, comments, dates, stars and IDs without transient data', async () => {
  const p = project(
    'Synthetic',
    { 'main.tex': 'Hello', 'fig.png': Uint8Array.of(0, 3, 255) },
    'main.tex',
  )
  p.comments = { 'main.tex': [{ id: 'a', author: 'Author', line: 1, quote: 'Hello', body: 'Check me' }] }
  p.preview = { details: 'excluded' }
  p.shared = { id: 'excluded' }
  p.engine = 'XeLaTeX'
  const data = await encodeSync(p, p.id, initialVersion, true)
  const result = await decodeSync(data.bytes, p.id, initialVersion, data.version)
  assert.equal(result.starred, true)
  const { preview, shared, ...expected } = p
  assert.deepEqual(result.project, expected)
  assert.ok(!JSON.stringify(unpack(data.bytes)).includes('excluded'))
  await assert.rejects(decodeSync(data.bytes, p.id, initialVersion, 'deadbeef'))
  await assert.rejects(decodeSync(data.bytes, crypto.randomUUID(), initialVersion, data.version))
  const successor = await encodeSync(p, p.id, data.version, true)
  assert.equal(data.signature, successor.signature)
  assert.notEqual(data.version, successor.version)
  p.files['Leafset-sync.txt'] = 'hidden'
  await assert.rejects(encodeSync(p, p.id, data.version, true))
})
