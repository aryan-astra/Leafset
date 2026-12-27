import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import { unpack } from '../src/archive.ts'

const source = strToU8('hello')
const stored = () => zipSync({ 'main.tex': source }, { level: 0 })
function directory(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset)
  return new DataView(bytes.buffer, bytes.byteOffset + view.getUint32(bytes.length - 6, true))
}

test('ZIP import verifies binary contents and original sizes, including stored files', () => {
  const broken = stored()
  broken[30 + 'main.tex'.length] ^= 1
  assert.throws(() => unpack(broken), /damaged.*main.tex/i)
  const wrongSize = stored()
  directory(wrongSize).setUint32(24, source.length - 1, true)
  assert.throws(() => unpack(wrongSize), /damaged/i)
  const deflated = zipSync({ 'sample.pdf': Uint8Array.of(0, 11, 115, 255) })
  directory(deflated).setUint32(16, 0, true)
  assert.throws(() => unpack(deflated), /damaged.*sample.pdf/i)
  assert.throws(() => unpack(stored().slice(0, -4)), /ZIP/)
})

test('ignore directory and metadata records when counting project files', () => {
  const entries = Object.fromEntries(
    Array.from({ length: 500 }, (_, i) => ['src/' + i + '.tex', source]),
  )
  const archive = zipSync(
    { ...entries, 'src/': new Uint8Array(), '.git/logs/HEAD': source },
    { level: 0 },
  )
  assert.equal(Object.keys(unpack(archive)).length, 500)
})

test('duplicate ZIP entries are caught before extraction can replace the earlier file', () => {
  const duplicate = zipSync({ 'main.tex': source, 'copy.tex': strToU8('replacement') })
  const view = directory(duplicate)
  const next = 46 + 'main.tex'.length
  const replacement = new Uint8Array(view.buffer, view.byteOffset + next + 46, 'main.tex'.length)
  replacement.set(strToU8('main.tex'))
  assert.throws(() => unpack(duplicate), /Duplicate/)
  assert.throws(() => unpack(zipSync({ base: source, 'BASE/data.bin': source })), /folder/)
})

test('accept common ZIP separators while retaining relative path checks', () => {
  const archive = zipSync({ './paper/main.tex': source, 'paper\\parts\\intro.tex': source })
  assert.deepEqual(unpack(archive), { 'paper/main.tex': 'hello', 'paper/parts/intro.tex': 'hello' })
  for (const path of ['..\\hidden.tex', 'C:\\file.tex', '.\\..\\escape.tex', '\\\\server\\file.tex'])
    assert.throws(() => unpack(zipSync({ [path]: source })), /Unsafe/)
  assert.throws(() => unpack(zipSync({ 'a/b.tex': source, 'a\\b.tex': source })), /Duplicate/)
})

test('UTF-8 names without a ZIP language flag still import correctly', () => {
  const archive = zipSync({ 'résumé.tex': source })
  archive[7] &= ~8
  const header = directory(archive)
  header.setUint16(8, header.getUint16(8, true) & ~2048, true)
  assert.deepEqual(unpack(archive), { 'résumé.tex': 'hello' })
})

test('encrypted entries and symbolic links are never imported as project data', () => {
  const encrypted = stored()
  directory(encrypted).setUint16(8, 1, true)
  assert.throws(() => unpack(encrypted), /encrypted/i)
  const link = zipSync({ 'main.tex': [source, { os: 3, attrs: 0xa1ff0000 }] })
  assert.throws(() => unpack(link), /link/i)
})

test('a recognized backup manifest uses a separate slot at the 500-file boundary', () => {
  const files = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [i + '.tex', source]))
  const manifest = 'Leafset-sync.txt'
  const archive = zipSync({ ...files, [manifest]: source }, { level: 0 })
  assert.throws(() => unpack(archive), /500/)
  assert.throws(() => unpack(archive, false, 'Leafset-backup.txt'), /500/)
  assert.equal(Object.keys(unpack(archive, false, manifest)).length, 501)
})
