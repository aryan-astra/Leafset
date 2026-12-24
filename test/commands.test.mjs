import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localCommand, parseAction, proposedSource } from '../src/commands.ts'
import { project } from '../src/project.ts'
const p = project(
  'Demo',
  { 'main.tex': 'Paper\nTitle', 'notes.tex': 'A full section', 'photo.png': new Uint8Array() },
  'main.tex',
)
test('Whole commands stay local, while questions and quoted commands stay questions', () => {
  for (const [phrase, action] of [
    ['Could you please zoom in?', { type: 'zoom', value: 'in' }],
    ['/zoom out', { type: 'zoom', value: 'out' }],
    ['zoom to 170%', { type: 'zoom', value: 170 }],
    ['create 10 more PDF', { type: 'pdf_batch', count: 10 }],
    ['generate ten PDFs', { type: 'pdf_batch', count: 10 }],
    ['Create "Meeting notes.tex"', { type: 'new_file', file: 'Meeting notes.tex' }],
    [
      'Rename notes.tex to "Draft notes.tex"',
      { type: 'rename_file', file: 'notes.tex', name: 'Draft notes.tex' },
    ],
    ['Open "notes.tex" at line 1', { type: 'open_file', file: 'notes.tex', line: 1 }],
    ['Open notes.tex at line 1', { type: 'open_file', file: 'notes.tex', line: 1 }],
    ['show files', { type: 'panel', value: 'files' }],
    ['Go to page 2', { type: 'page', value: 2 }],
    ['Open MCP', { type: 'panel', value: 'agent' }],
  ]) {
    assert.deepEqual(localCommand(phrase), action)
    parseAction(p, action)
  }
  for (const q of [
    'Explain how to zoom in',
    'What does "build PDF" do?',
    'Create 10 different PDFs for attendees',
    'Do not export PDF',
    'Add a methods section to main.tex',
    'Remove duplicate citations from bibliography.bib',
    'Create a title for notes.tex',
    'How can I create 2 PDFs?',
  ])
    assert.equal(localCommand(q), undefined)
})
test('Open a main file with spaces using the command guide syntax', () => {
  const main = 'Research Draft.tex'
  const doc = project('Demo', { [main]: 'First line' }, main)
  assert.equal(parseAction(doc, localCommand('Open "' + main + '"')).file, main)
})
test('Reject unexpected fields, invalid scope and ambiguous operations', () => {
  for (const value of [
    null,
    [],
    { type: 'eval' },
    { type: 'build', url: 'x' },
    { type: 'zoom', value: 900 },
    { type: 'open_file', file: 'toString' },
    { type: 'open_file', file: 'main.tex', line: 3 },
    { type: 'new_file', file: '../x.tex' },
    { type: 'new_file', file: 'MAIN.tex' },
    { type: 'rename_file', file: 'photo.png', name: 'a.tex' },
    { type: 'remove_file', file: 'main.tex' },
    { type: 'pdf_batch', count: 26 },
    { type: 'edit_files', edits: [] },
    { type: 'panel', value: 'token' },
  ])
    assert.throws(() => parseAction(p, value))
})
test('File plans are immutable, unique and checked for broken citations before review', () => {
  const plan = (edits) => proposedSource(p, parseAction(p, { type: 'edit_files', edits }))
  const edit = { file: 'main.tex', before: 'Paper', after: 'Article' }
  const next = plan([edit, { file: 'notes.tex', before: 'full', after: 'short' }])
  assert.equal(next.files['main.tex'], 'Article\nTitle')
  assert.equal(next.files['notes.tex'], 'A short section')
  assert.equal(p.files['main.tex'], 'Paper\nTitle')
  assert.throws(() => plan([edit, edit]))
  assert.throws(() => plan([{ ...edit, after: '\\cite{unknown}' }]))
  assert.throws(() => plan([{ ...edit, before: 'Absent' }]))
  assert.equal(
    proposedSource(p, parseAction(p, { type: 'rename_file', file: 'main.tex', name: 'other.tex' })).main,
    'other.tex',
  )
})
