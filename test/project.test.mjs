import { checkProse } from '../src/changes.ts'
import { classify, writingRequest, packagePrompt } from '../src/routing.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, zipSync, unzipSync } from 'fflate'
import { decode, pack, packProjects, unpack, flattenRoot } from '../src/archive.ts'
import { checkpoint, sameSources, indexFiles, mainCandidates, project, safePath } from '../src/project.ts'
import {
  passages,
  parseReview,
  parseAnswer,
  apply,
  caution,
  checkReferences,
  contextFor,
} from '../src/changes.ts'

test('chat displays plain text but malformed changes cannot execute', () => {
  assert.deepEqual(parseAnswer('A short answer.', 'x'), { note: 'A short answer.', edits: [] })
  assert.throws(() => parseReview('A short answer.', 'x'), /complete review/)
  assert.throws(() => parseAnswer('{"note":"unfinished', 'x'), /complete review/)
})
test('a multiline proposal preserves Windows newlines and still requires a unique match', () => {
  const text = 'Heading\r\nFirst\r\nSecond'
  const response = JSON.stringify({
    note: 'review',
    edits: [{ before: 'First\nSecond', after: 'One\nTwo' }],
  })
  assert.equal(apply(text, parseReview(response, text).edits), 'Heading\r\nOne\r\nTwo')
  assert.throws(() => parseReview(response, text + '\r\n' + text), /unique/)
})

test('checkpoints retain comments at their original paths, including an empty initial state', () => {
  const p = project('Draft', { 'main.tex': 'hello' }, 'main.tex')
  const note = { id: '1', author: 'A', line: 1, quote: 'hello', body: 'Check wording' }
  p.history = checkpoint(p, 'Before comment')
  p.comments = { 'main.tex': [note] }
  p.history = checkpoint(p, 'Before rename')
  p.comments = { 'new.tex': [note] }
  assert.deepEqual(p.history[0].comments, { 'main.tex': [note] })
  assert.deepEqual(p.history[1].comments, {})
})
test('portable upload preserves files, unicode and binary data', () => {
  const files = {
    'paper/main.tex': '\\documentclass{article}\r\n% Δ\n',
    'paper/references.bib': '@book{a, title={B}}',
    'paper/images/p.png': new Uint8Array([1, 0, 1, 255]),
  }
  assert.deepEqual(unpack(pack(files)), files)
  const flat = flattenRoot(files)
  assert.deepEqual(mainCandidates(flat), ['main.tex'])
  assert.deepEqual(flat['images/p.png'], files['paper/images/p.png'])
})
test('reject hidden, traversing, dangerous, ambiguous or oversized projects', () => {
  for (const s of [
    '../test.tex',
    'a/../../b',
    './.env',
    'C:/a',
    '/a',
    'b//a',
    'script.bat',
    'a\\b',
    '__proto__',
    'a/.git/config',
  ])
    assert.throws(() => safePath(s))
  assert.throws(() => unpack(zipSync({ '../evil.tex': strToU8('bad') })))
  assert.throws(() =>
    decode([
      ['Main.tex', new Uint8Array()],
      ['main.tex', new Uint8Array()],
    ]),
  )
  assert.throws(() =>
    unpack(pack(Object.fromEntries(Array.from({ length: 501 }, (_, i) => [i + '.tex', ''])))),
  )
})
test('ignore local editor metadata in project exports without importing hidden secrets', () => {
  const clean = unpack(
    zipSync({
      'main.tex': strToU8('Hello'),
      '.latexmkrc': strToU8('ignored'),
      '.gitignore': strToU8('ignored'),
    }),
  )
  assert.deepEqual(clean, { 'main.tex': 'Hello' })
  assert.throws(() => unpack(zipSync({ '.env': strToU8('ignore') })))
})
test('main candidates distinguish included fragments and engine preferences', () => {
  const files = { 'body.tex': 'Text', 'report.tex': '\\documentclass{report}\n\\usepackage{fontspec}' }
  assert.deepEqual(mainCandidates(files), ['report.tex'])
  assert.equal(project('t', files, 'report.tex').engine, 'XeLaTeX')
})
test('bibliography detects multiple keys, duplicates and absent entries', () => {
  const i = indexFiles({
    'a.tex': '\\section{Intro}\n\\cite{a, b}% \\cite{c}',
    'r.bib': '@book{a,title={One}}\n@book{a,title={Two}}',
  })
  assert.equal(i.outline[0].name, 'Intro')
  assert.deepEqual(i.missing, ['b'])
  assert.deepEqual(i.duplicates, ['a'])
})
test('edit patches use original offsets even if replacement repeats another target', () => {
  const edits = [
    { before: 'a', after: 'bc' },
    { before: 'bc', after: 'z' },
  ]
  assert.equal(apply('abc', parseReview(JSON.stringify({ note: 'edit', edits }), 'abc').edits), 'bcz')
})
test('ambiguous, absent and overlapping targets fail without applying', () => {
  for (const keys of [['apples'], ['a'], ['aab', 'ab']]) {
    assert.throws(() =>
      parseReview(
        JSON.stringify({ note: 'x', edits: keys.map((before) => ({ before, after: 'x' })) }),
        'aab',
      ),
    )
  }
})
test('only a completely empty file can receive one empty-anchor insertion', () => {
  const insert = { before: '', after: 'Start here.' }
  const review = (target, edits) => parseReview(JSON.stringify({ note: 'Draft', edits }), target)
  assert.equal(apply('', review('', [insert]).edits), 'Start here.')
  assert.throws(() => review('existing', [insert]))
  assert.throws(() => review('', [insert, insert]))
})
test('validation blocks newly broken citations even when TeX would produce a PDF', () => {
  const base = { 'main.tex': '\\cite{old}', 'a.bib': '@book{a,title={New}}' }
  assert.doesNotThrow(() => checkReferences(base, { ...base, 'main.tex': '\\cite{a,old}' }))
  assert.throws(() => checkReferences(base, { ...base, 'main.tex': '\\cite{invented}' }))
  assert.throws(() => checkReferences(base, { ...base, 'b.bib': '@book{a,title={Duplicate}}' }))
})
test('Autopilot distinguishes unchanged document structure from edits inside math or a citation', () => {
  const before = '\\documentclass{article}\nSummer \\[x=y\\] \\cite{seed}'
  for (const [from, to] of [
    ['seed', 'tree'],
    ['x', 'z'],
    ['article', 'report'],
    ['Summer', '\\input{chapter}'],
  ])
    assert.equal(caution([{ before, after: before.replace(from, to) }]), true)
  assert.equal(caution([{ before, after: before.replace('Summer', 'Winter') }]), false)
})
test('Autopilot reviews changed link destinations while leaving link text editable', () => {
  for (const link of [
    '\\href{https://example.org/paper}{Read more}',
    '\\url {https://example.org/paper}',
    '\\href[page=2]{https://example.org/paper}{Read more}',
    '\\hyperref[paper]{Read more}',
  ]) {
    const redirected = link.replace('paper', 'other')
    assert.equal(caution([{ before: link, after: redirected }]), true, link)
    assert.throws(() => checkProse(link, redirected))
  }
  const before = '\\href{https://example.org/paper}{Read more}'
  const after = before.replace('Read more', 'See details')
  assert.equal(caution([{ before, after }]), false)
  assert.doesNotThrow(() => checkProse(before, after))
})
test('sensitive edits require review and unrelated files stay out of excerpts', () => {
  for (const before of ['24 weeks', 'see \\cite{sample}', '$x^2$'])
    assert.equal(caution([{ before, after: 'Other' }]), true)
  const c = contextFor(
    { 'paper.tex': 'Shade', 'notes.txt': 'Secret text', 'fig.png': new Uint8Array([1]) },
    'paper.tex',
    'Shorten',
    'Shade',
  )
  assert.deepEqual(c.excerpts, [])
})
test('outline follows nested inputs in document order and tolerates cycles', () => {
  const { outline } = indexFiles(
    {
      'parts/results.tex': '\\subsection{Results}\\input{paper}',
      'paper.tex': '\\section{Start}\n\\input{parts/methods}\n\\section{Discussion}',
      'parts/methods.tex': '\\section{Methods}\\include{results.tex}',
    },
    'paper.tex',
  )
  assert.deepEqual(
    outline.map((s) => s.name),
    ['Start', 'Methods', 'Results', 'Discussion'],
  )
  assert.equal(outline[2].file, 'parts/results.tex')
  assert.equal(outline[3].line, 3)
})
test('bounded context ranks distant evidence and avoids repeated target text', () => {
  const pages = Array.from(
    { length: 30 },
    (_, i) =>
      '[Page ' + (i + 1) + ']\n' + (i === 21 ? 'orbital velocity' : 'tundra') + ' data'.repeat(205),
  ).join('\n')
  const result = passages(pages, 'How is orbital velocity estimated?')
  assert.ok(result.length <= 12000)
  assert.match(result, /\[Page 22\]\norbital velocity/)
  const source = '\\begin{equation}v = 2\\end{equation}'
  const extra = contextFor(
    {
      'main.tex': source,
      'orbit.tex': 'Deriving orbital velocity',
      'unrelated.tex': 'A clinical report',
    },
    'main.tex',
    'Explain orbital velocity',
    source,
  )
  assert.deepEqual(extra.files, ['main.tex', 'orbit.tex'])
  assert.equal(extra.excerpts.length, 1)
  assert(!JSON.stringify(extra).includes('equation'))
})
test('undo can reuse exact output but changed dependencies and compilers cannot', () => {
  const files = { 'main.tex': 'original', 'notes.tex': 'body', 'image.png': new Uint8Array([1]) }
  const src = project('Check', files, 'main.tex')
  assert(sameSources(src, { ...src, files: { ...files } }))
  for (const changed of [
    { 'main.tex': 'revision' },
    { 'notes.tex': 'different' },
    { 'image.png': new Uint8Array([2]) },
    { 'new.tex': 'file' },
  ])
    assert(!sameSources(src, { ...src, files: { ...files, ...changed } }))
  assert(!sameSources(src, { ...src, engine: 'LuaLaTeX' }))
  assert(!sameSources(src, { ...src, main: 'notes.tex' }))
})
test('image prompts and source commands use different routes', () => {
  assert.equal(classify('Generate an image of a microscope', false), 'Illustration')
  assert.equal(classify('Make a LaTeX image macro', false), 'Edit')
  assert.equal(classify('Explain the image', true), 'Chat')
  assert.match(writingRequest('Humanize this passage'), /Preserve every fact/)
  assert.equal(writingRequest('Correct this sentence'), 'Correct this sentence')
  const prompt = packagePrompt({
    request: 'fix',
    target: 'teh',
    file: 'a.tex',
    context: {},
    base: { files: { 'b.tex': 'private' } },
  })
  assert(!prompt.includes('private'))
})
test('voice revisions protect equations, numbers, paragraphs and citations', () => {
  const original = 'We found $a=b$ at 12 sites.\\cite{source}\n\nThen we left.'
  assert.doesNotThrow(() => checkProse(original, original.replace('found', 'observed')))
  for (const [from, to] of [
    ['12', '13'],
    ['source', 'other'],
    ['a=b', 'x=y'],
    ['\n\n', ' '],
  ])
    assert.throws(() => checkProse(original, original.replace(from, to)))
})
test('batch ZIP contains separate importable archives for identically named projects', () => {
  const files = { 'main.tex': 'Δ', 'figures/view.png': new Uint8Array([0, 255]) }
  const a = { name: '../draft:31', files }
  const b = { name: a.name, files: { 'resume.tex': 'resume' } }
  const entries = unzipSync(packProjects([a, b]))
  const names = Object.keys(entries)
  assert.equal(names.length, 2)
  assert.ok(names.every((name) => !/[\\/:]/.test(name) && name.endsWith('.zip')))
  assert.deepEqual(unpack(entries[names[0]]), a.files)
  assert.deepEqual(unpack(entries[names[1]]), b.files)
})
test('An explicit project path gets priority even without a matching passage', () => {
  const result = contextFor(
    {
      'main.tex': 'Start',
      'notes.tex': 'Unrelated file',
      'draft/notes.tex': 'Outline for tomorrow',
      'other.tex': 'Notes\n\nEdit notes\n\nDraft\n\nShorten notes',
    },
    'main.tex',
    'Please edit draft/notes.tex.',
    'Start',
  )
  assert.equal(result.excerpts[0], 'draft/notes.tex: Outline for tomorrow')
  assert.ok(!result.files.includes('notes.tex'))
  assert.ok(result.excerpts.length <= 4)
})
