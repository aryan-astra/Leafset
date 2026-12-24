import test from 'node:test'
import assert from 'node:assert/strict'
import { SharedDocument } from '../src/SharedDocument.ts'
import { project } from '../src/project.ts'
const p = project(
  'Experiment',
  { 'main.tex': 'start middle end', 'method.tex': 'version 1', 'figure.png': new Uint8Array([1, 0, 2]) },
  'main.tex',
)
function pair() {
  const one = new SharedDocument(crypto.randomUUID())
  one.put(p, 'Ryan')
  const two = new SharedDocument(one.id)
  two.merge(one.diff())
  return [one, two]
}
test('Concurrent text, rename, new files, comments and offline edits converge after restart', () => {
  const [a, b] = pair()
  a.put(
    {
      ...p,
      files: {
        ...p.files,
        'main.tex': 'NEW start middle end',
        'method.tex': 'version 2',
        'fig.tex': 'test',
      },
    },
    'One',
  )
  const files = {
    'main.tex': 'start middle end NEW',
    'proof.tex': 'version 1',
    'figure.png': p.files['figure.png'],
  }
  const comment = { id: 'x', author: 'Editor', quote: '', body: 'Hello', line: 1 }
  b.put({ ...p, files, comments: { 'proof.tex': [comment] }, engine: 'XeLaTeX' }, 'Two')
  const restored = new SharedDocument(a.id, structuredClone(a.state))
  const v = restored.vector()
  restored.merge(b.diff(v))
  b.merge(restored.diff(b.vector()))
  const doc = b.read()
  assert.deepEqual(doc, restored.read())
  assert.equal(doc.files['main.tex'], 'NEW start middle end NEW')
  assert.equal(doc.files['proof.tex'], 'version 2')
  assert.equal(doc.files['fig.tex'], 'test')
  assert.equal(doc.engine, 'XeLaTeX')
  assert.deepEqual(doc.comments['proof.tex'], [comment])
  assert.equal(b.put(structuredClone(doc), 'Other'), undefined)
})
test('Concurrent filenames are kept and small edits leave binary attachments out', () => {
  const [a, b] = pair()
  const update = a.put({ ...p, files: { ...p.files, 'notes.tex': 'one' } }, 'One')
  assert.ok(update.length < 1024)
  b.put({ ...p, files: { ...p.files, 'notes.tex': 'two' } }, 'Two')
  a.merge(b.diff())
  b.merge(a.diff())
  assert.deepEqual(a.read(), b.read())
  assert.deepEqual(
    Object.entries(b.read().files)
      .filter(([k]) => k.startsWith('notes'))
      .map(([, v]) => v)
      .sort(),
    ['one', 'two'],
  )
})
test('Invalid shared paths are rejected before the workspace sees them', () => {
  const [a, b] = pair()
  const patch = a.put({ ...p, files: { ...p.files, '../unsafe.tex': 'x' } }, 'Peer')
  assert.throws(() => b.merge(patch))
})
