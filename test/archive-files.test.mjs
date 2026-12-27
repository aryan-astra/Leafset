import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assertProjectPaths, mainCandidates, safePath } from '../src/project.ts'

test('a UTF-8 byte order mark does not hide the main document', () => {
  const files = { 'main.tex': 'fragment', 'paper.tex': '\uFEFF\\documentclass{article}' }
  assert.deepEqual(mainCandidates(files), ['paper.tex'])
})

test('project paths reject Windows devices, trailing dots and misleading names in any directory', () => {
  for (const path of [
    'con.tex',
    'AUX/part.tex',
    'dir/NuL.tar.gz',
    'directory/Prn .tex',
    'COM¹.txt',
    'Lpt9.bib',
    'report./file.tex',
    'data.png.',
    'name\u202etxt.tex',
    'bad\udc00.tex',
  ])
    assert.throws(() => safePath(path), /Unsafe/, path)
  assert.equal(safePath('Thèse/猫/COM10.tex'), 'Thèse/猫/COM10.tex')
  assert.equal(safePath('e\u0301.tex'), 'é.tex')
})

test('project paths reject conflicting entries even on case-insensitive file systems', () => {
  for (const paths of [
    ['Thèse.tex', 'THE\u0300SE.tex'],
    ['figures', 'Figures/sub/map.png'],
    ['Figures/sub/map.png', 'FIGURES'],
    ['a/b/c.tex', 'a/B'],
  ])
    assert.throws(() => assertProjectPaths(paths), /Duplicate|folder/)
  assert.doesNotThrow(() => assertProjectPaths(['a/b.tex', 'a/b.tex.txt', 'a/c.tex', 'b.tex']))
})
