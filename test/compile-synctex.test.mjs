import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { positions } from '../src/compile.ts'

test('SyncTeX jumps to the included file when multiple folders use the same name', () => {
  const files = ['intro.tex', 'sections/intro.tex', 'book/sections/intro.tex', 'book/main.tex']
  const input = [
    'Input:1:/home/web_user/project_dir/./sections/intro.tex',
    'Input:2:./sections/intro.tex',
    'Input:3:./main.tex',
    'Input:4:/home/web_user/project_dir/intro.tex',
    '{1',
    'x1,3:101,202',
    'g2,4:102,=',
    'h3,5:103,303',
    'k4,6:104,404',
  ].join('\r\n')
  for (const bytes of [new TextEncoder().encode(input), gzipSync(input)]) {
    const map = positions(bytes, files, 'book/main.tex')
    assert.deepEqual(
      map.map(({ file, line }) => [file, line]),
      [
        ['sections/intro.tex', 3],
        ['book/sections/intro.tex', 4],
        ['book/main.tex', 5],
        ['intro.tex', 6],
      ],
    )
    assert.equal(map[0].y, map[1].y)
  }
})

test('an unavailable or malformed source map leaves the PDF usable', () => {
  assert.deepEqual(positions(undefined, []), [])
  assert.deepEqual(positions(new Uint8Array([31, 139, 8]), []), [])
})
