import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indexFiles } from '../src/project.ts'

test('bibliography search retains nested, quoted and multiline titles and skips comments', () => {
  const bib = [
    '% @book{hidden, title={Ignore}}',
    '@comment{',
    '  @book{alsoHidden,title={Ignore}}',
    '}',
    '@string{journal="test"}',
    '@article{one, title = {{A} test,',
    '  with @ and {B}}, author = "Test, Author", year = 2024}',
    '@misc(two, title="Quoted {B}, (example)") @misc{three, title={Last}}',
  ].join('\n')
  const { cites } = indexFiles({ 'test.bib': bib })
  assert.deepEqual(
    cites.map((c) => c.key),
    ['one', 'two', 'three'],
  )
  assert.equal(cites[0].title, 'A test, with @ and B · Test, Author · 2024')
  assert.equal(cites[1].title, 'Quoted B, (example)')
})

test('references never turn imported keys into commands or multiple citations', () => {
  const { cites } = indexFiles({
    'book.bib': '@misc{safe:key_1 ,title={Title}}\n@book{bad\\input, title={Test}}\n@book{one%two,}',
    'file.tex': '\\bibitem{bad\\foo} \\bibitem{a,b} \\bibitem{key_2}',
  })
  assert.deepEqual(
    cites.map((c) => c.key),
    ['safe:key_1', 'key_2'],
  )
})

test('missing-key checks include spaced and multiline citations but skip comments and line breaks', () => {
  const { missing } = indexFiles({
    'work.tex': [
      '\\cite [see] [p. 4] {listed,',
      '  absent} % \\cite{ignored}',
      '\\textcite*',
      '  {other}',
      '\\\\cite{plainText}',
      '\\\\% \\cite{comment}',
      '10\\% \\cite{last}',
      '\\nocite{*}',
    ].join('\n'),
    'works.bib': '@article{listed, title={Synthetic}}',
  })
  assert.deepEqual(missing, ['absent', 'other', 'last'])
})
