import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { pack, readImport, unpack } from '../src/archive.ts'

test('repeated backups get stable ZIP order and timestamps without changing sources', () => {
  const files = { 'text.tex': 'hello', 'figure.png': Uint8Array.of(0, 1, 255) }
  const first = pack(files, true)
  assert.deepEqual(first, pack(Object.fromEntries(Object.entries(files).reverse()), true))
  assert.deepEqual(unpack(first), files)
  const dates = []
  unzipSync(first, { filter: ({ mtime }) => dates.push(mtime.getFullYear()) > 0 })
  assert.deepEqual(dates, [1980, 1980])
})

function zipped(bytes) {
  return [new File([bytes], 'paper.zip')]
}

test('project imports keep the original root for source ZIPs and attachments', async () => {
  const files = { 'src/main.tex': '\\input{src/one}', 'src/one.tex': 'text' }
  const archive = pack(files)
  assert.deepEqual(Object.keys(unzipSync(archive)), Object.keys(files))
  assert.deepEqual(await readImport(zipped(archive), false, true), files)
  const thirdParty = zipSync({ 'paper/main.tex': strToU8('text') })
  assert.deepEqual(await readImport(zipped(thirdParty), false, true), { 'main.tex': 'text' })
  assert.deepEqual(await readImport(zipped(thirdParty)), { 'paper/main.tex': 'text' })
})

test('folder selection excludes local metadata before counting or reading it', async () => {
  const file = new File(['\\documentclass{article}'], 'main.tex')
  Object.defineProperty(file, 'webkitRelativePath', { value: 'paper/src/main.tex' })
  const hidden = Array.from({ length: 501 }, (_, n) => ({
    name: n + '.txt',
    webkitRelativePath: 'paper/.git/' + n + '.txt',
    size: 1_000_000,
    arrayBuffer: () => assert.fail('ignored data read'),
  }))
  assert.deepEqual(await readImport([file, ...hidden], true, true), {
    'src/main.tex': '\\documentclass{article}',
  })
  await assert.rejects(readImport(hidden, true), /No project files/)
})

test('a folder with just a ZIP keeps the file as a binary asset', async () => {
  const bytes = pack({ 'main.tex': 'hello' })
  const [file] = zipped(bytes)
  Object.defineProperty(file, 'webkitRelativePath', { value: 'paper/data/files.zip' })
  assert.deepEqual(await readImport([file], true), { 'data/files.zip': bytes })
})

test('text with a BOM and CRLF and binary data files all survive re-import', async () => {
  const files = {
    'main.tex': '\uFEFF\\documentclass{article}\r\n% Δ\r\n',
    'raw.dat': Uint8Array.of(0, 13, 10, 1, 2),
    'encoding.csv': Uint8Array.of(0xff, 0xfe, 0, 65),
    'table.dat': 'x y\n1 2',
  }
  assert.deepEqual(unpack(pack(files)), files)
  await assert.rejects(readImport([new File(['a\0b\0'], 'main.tex')]), /UTF-8/)
})

test('duplicate, normalized and file-folder collisions cannot overwrite an entry on export', () => {
  assert.throws(() => pack({ 'e\u0301.tex': 'a', 'é.tex': 'b' }), /Duplicate/)
  assert.throws(() => pack({ 'draft.tex': 'a', 'DRAFT.tex': 'b' }), /Duplicate/)
  assert.throws(() => pack({ dir: 'a', 'dir/one.tex': 'b' }), /folder/)
})
