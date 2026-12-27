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
