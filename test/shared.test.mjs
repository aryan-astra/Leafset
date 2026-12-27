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
test('Replacing emoji with a common surrogate preserves the exact text across a restart', () => {
  const [a, b] = pair()
  for (const text of ['a😀z', 'a😃z', 'a🈃z']) {
    const update = a.put({ ...p, files: { ...p.files, 'main.tex': text } }, 'Editor')
    assert.equal(b.merge(update).files['main.tex'], text)
    assert.equal(new SharedDocument(a.id, a.state).read().files['main.tex'], text)
  }
})
test('Compacting the local log never retransmits a full attachment for a keystroke', () => {
  const a = new SharedDocument(crypto.randomUUID())
  const files = { ...p.files, 'large.png': new Uint8Array(64000) }
  a.put({ ...p, files }, 'Editor')
  for (let n = 0; n < 100; n++) {
    const update = a.put({ ...p, files: { ...files, 'main.tex': 'page ' + n } }, 'Editor')
    assert.ok(update.length < 1024, 'large patch on edit ' + n)
  }
  const restored = new SharedDocument(a.id, a.state).read()
  assert.equal(restored.files['main.tex'], 'page 99')
  assert.deepEqual(restored.files['large.png'], files['large.png'])
})
test('Relayed inserts and deletions survive a restart before their dependencies arrive', () => {
  for (const suffix of [' added later', '']) {
    const [sender, receiver] = pair()
    const edit = (text) => sender.put({ ...p, files: { ...p.files, 'main.tex': text } }, 'Editor')
    const first = edit('start middle end added')
    const later = edit('start middle end' + suffix)
    receiver.merge(later)
    assert.equal(receiver.pending, true)
    const restored = new SharedDocument(receiver.id, structuredClone(receiver.state))
    restored.merge(first)
    assert.equal(restored.pending, false)
    assert.deepEqual(restored.read(), sender.read())
  }
})
