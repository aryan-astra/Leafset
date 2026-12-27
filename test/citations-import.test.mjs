import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indexFiles } from '../src/project.ts'
import { catalogArticles, entry, referenceFor } from '../src/citations.ts'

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

test('catalog identity uses complete identifiers rather than title text, prefixes or generated keys', () => {
  const files = {
    'main.tex': '\\bibitem{DOI101234example1-2}',
    'works.bib': [
      '@article{doi101234example1, doi={10.1234/example1}}',
      '@article{other, doi={10.1234/example_12}}',
      '@misc{note, title={10.1234/example_1}}',
      '% doi = {10.1234/example_1}',
    ].join('\n'),
  }
  assert.deepEqual(referenceFor(item, indexFiles(files).cites), {
    key: 'doi101234example1-3',
    added: false,
  })
  for (const field of ['DOI = "10.1234/EXAMPLE_1"', 'url={https://doi.org/10.1234/example\\_1}']) {
    const { cites } = indexFiles({ ...files, 'more.bib': '@misc{custom,' + field + '}' })
    assert.deepEqual(referenceFor(item, cites), { key: 'custom', added: true })
  }
  const paper = { ...item, id: 'hep-th/9901001v2', arxiv: true }
  const { cites } = indexFiles({ 'works.bib': entry(paper, 'archive') })
  assert.deepEqual(referenceFor(paper, cites), { key: 'archive', added: true })
  assert.equal(referenceFor({ ...paper, id: 'hep-th/9901001v3' }, cites).added, false)
})
