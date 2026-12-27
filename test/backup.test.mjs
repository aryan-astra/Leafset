import test from 'node:test'
import assert from 'node:assert/strict'
import { project } from '../src/project.ts'
import { backup, fingerprint, restore } from '../src/backup.ts'
import { pack } from '../src/archive.ts'
test('Backup round trip restores root, compiler and assets under a fresh ID', () => {
  const p = project(
    'Example',
    { 'main.tex': 'hello', 'notes.tex': 'notes', 'assets/test.pdf': new Uint8Array([2, 3]) },
    'notes.tex',
  )
  p.engine = 'LuaLaTeX'
  const copy = restore(backup(p), 'backup.zip')
  assert.notEqual(p.id, copy.id)
  assert.equal(copy.main, p.main)
  assert.equal(copy.engine, p.engine)
  assert.deepEqual(copy.files, p.files)
  assert.equal(copy.name, 'Example (copy)')
  assert.throws(() => restore(pack({ 'notes.txt': 'test' }), 'backup.zip'), /No LaTeX/)
  assert.throws(() => backup({ ...p, files: { ...p.files, 'Leafset-backup.txt': 'test' } }), /Rename/)
})
test('An empty, explicitly selected root survives alongside another document', () => {
  const p = project(
    'Example',
    { 'draft.tex': '', 'sample.tex': '\\documentclass{article}' },
    'draft.tex',
  )
  assert.equal(restore(backup(p), 'backup.zip').main, 'draft.tex')
})
test('a full 500-file backup can be recovered without silently changing the chosen root', () => {
  const files = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [i + '.tex', 'data']))
  const p = project('Full', files, '40.tex')
  const bytes = backup(p)
  const copy = restore(bytes, 'backup.zip')
  assert.deepEqual(copy.files, p.files)
  assert.equal(copy.main, p.main)
  const reordered = { ...p, files: Object.fromEntries(Object.entries(files).reverse()) }
  assert.deepEqual(backup(reordered), bytes)
  assert.throws(() => backup({ ...p, files: { ...files, 'extra.tex': 'extra' } }), /500/)
})
test('a damaged Leafset manifest cannot fall back to the wrong root or compiler', () => {
  for (const meta of [
    { main: 'missing.tex', engine: 'pdfLaTeX' },
    { main: 'main.tex', engine: 'unknown' },
  ]) {
    const zip = pack({
      'main.tex': 'different',
      'Leafset-backup.txt': JSON.stringify({ format: 'Leafset/1', name: 'Sample', ...meta }),
    })
    assert.throws(() => restore(zip, 'backup.zip'), /backup/i)
  }
})
test('Automatic backup detects document and settings changes and ignores local history', async () => {
  const p = project('Example', { 'main.tex': 'draft', 'asset.pdf': new Uint8Array([0, 1]) }, 'main.tex')
  const original = await fingerprint(p)
  assert.equal(
    await fingerprint({
      ...p,
      revision: 1,
      history: [p],
      files: { 'asset.pdf': new Uint8Array([0, 1]), 'main.tex': 'draft' },
    }),
    original,
  )
  assert.notEqual(await fingerprint({ ...p, engine: 'XeLaTeX' }), original)
  assert.notEqual(
    await fingerprint({ ...p, files: { ...p.files, 'asset.pdf': new Uint8Array([0, 2]) } }),
    original,
  )
})
