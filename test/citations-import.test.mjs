import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indexFiles } from '../src/project.ts'
import { catalogArticles, entry } from '../src/citations.ts'

const item = { title: 'Synthetic', authors: ['Test Author'], id: '10.1234/example_1', year: '2024' }

test('catalog results require complete records and preserve versioned arXiv identifiers', () => {
  const old = { ...item, id: 'hep-th/9901001v2', arxiv: true }
  const modern = { ...old, id: '2403.12345v3' }
  const results = catalogArticles([
    null,
    { ...item, title: ' ' },
    { ...item, authors: ['First', ''] },
    { ...item, year: ['2024'] },
    { ...item, id: '10.1234/unsafe\\command' },
    { ...old, id: '../123' },
    { ...old, id: 'error' },
    old,
    modern,
    item,
    { ...item, id: '10.1234/EXAMPLE_1' },
  ])
  assert.deepEqual(results, [old, modern, item])
  assert.match(entry(old, 'test'), /eprint = \{hep-th\/9901001v2\}/)
})

test('BibTeX preserves literal special characters without admitting catalog TeX commands', () => {
  const record = {
    ...item,
    title: 'A { B } \\input{test} ~ ^ % & _ # $',
    authors: ['Team A and B', 'Test & Author'],
  }
  const bib = entry(record, 'test')
  assert.ok(bib.includes('A \\textbraceleft{} B \\textbraceright{} \\textbackslash{}input'))
  assert.ok(bib.includes('\\textasciitilde{} \\textasciicircum{} \\% \\& \\_ \\# \\$'))
  assert.ok(bib.includes('author = {{Team A and B} and Test \\& Author}'))
  assert.ok(bib.includes('doi = {10.1234/example_1}'))
  assert.ok(bib.includes('howpublished = {doi:10.1234/example\\_1}'))
  assert.ok(!bib.includes('\\input'))
  assert.deepEqual(
    indexFiles({ 'test.bib': bib }).cites.map((c) => c.key),
    ['test'],
  )
})
