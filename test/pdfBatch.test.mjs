import assert from 'node:assert/strict'
import { test } from 'node:test'
import { strFromU8, strToU8, unzipSync } from 'fflate'
import { MAX_PDF_BATCH_COUNT, pdfBatch, validatePdfBatch } from '../src/pdfBatch.ts'
import { project } from '../src/project.ts'

const pdf = (body) => strToU8(`%PDF-1.7\n${body}\n%%EOF`)
const fixture = () =>
  project(
    '../Batch: trial',
    {
      'main.tex': 'Use the default text.\\cite{sample}',
      'parts/alternate.tex': 'An alternate main file.',
      'references.bib': '@book{sample,title={Sample}}',
      'figure.png': new Uint8Array([255]),
    },
    'main.tex',
  )

test('numbered PDFs compile once and round trip through a single ZIP', async () => {
  const base = fixture()
  const original = pdf('expected output')
  const reports = []
  let builds = 0
  const archive = await pdfBatch(
    base,
    { count: 12 },
    async (temporary) => {
      builds++
      assert.notEqual(temporary.files, base.files)
      assert.deepEqual(temporary, base)
      return original
    },
    new AbortController().signal,
    (...step) => reports.push(step),
  )
  const entries = Object.entries(unzipSync(archive))
  assert.equal(builds, 1)
  assert.equal(entries.length, 12)
  assert.deepEqual(reports, [
    [0, 12],
    [12, 12],
  ])
  for (const [index, [name, contents]] of entries.entries()) {
    assert.match(name, new RegExp(`^${String(index + 1).padStart(2, '0')} - `))
    assert.match(name, /^[^/\\:]+\.pdf$/)
    assert.deepEqual(contents, original)
  }
})

test('variants use the requested main and literal replacements on independent temporary copies', async () => {
  const base = fixture()
  const archive = await pdfBatch(
    base,
    {
      variants: [
        { name: 'Alternate.PDF', main: 'parts/alternate.tex' },
        { name: 'One', file: 'main.tex', before: 'default text', after: '$& first' },
        { name: 'Two', file: 'main.tex', before: 'default text', after: 'second' },
        { name: 'Original' },
      ],
    },
    async (document) => pdf(document.files[document.main]),
    new AbortController().signal,
    () => {},
  )

  assert.deepEqual(
    Object.fromEntries(
      Object.entries(unzipSync(archive)).map(([name, bytes]) => [name, strFromU8(bytes)]),
    ),
    {
      'Alternate.pdf': '%PDF-1.7\nAn alternate main file.\n%%EOF',
      'One.pdf': '%PDF-1.7\nUse the $& first.\\cite{sample}\n%%EOF',
      'Two.pdf': '%PDF-1.7\nUse the second.\\cite{sample}\n%%EOF',
      'Original.pdf': '%PDF-1.7\nUse the default text.\\cite{sample}\n%%EOF',
    },
  )
  assert.deepEqual(base.files, fixture().files)
  assert.equal(base.main, 'main.tex')
})

test('preflight validates names, paths, counts, replacement scope and bibliography', async () => {
  const base = fixture()
  const validate = (variants) => validatePdfBatch(base, { variants })
  for (const count of [0, -1, 1.5, NaN, MAX_PDF_BATCH_COUNT + 1])
    assert.throws(() => validatePdfBatch(base, { count }), /between 1 and 25/)
  assert.throws(() => validate([]), /between 1 and 25/)
  for (const name of ['../name', 'nested/name', 'COM1', '.hidden', 'bad\u202ename', 'trailing..pdf'])
    assert.throws(() => validate([{ name }]))
  assert.throws(() => validate([{ name: 'Report' }, { name: 'report.PDF' }]), /Duplicate PDF name/)
  assert.throws(() => validate([{ name: 'Report', main: 'absent.tex' }]), /existing .tex main file/)
  assert.throws(() => validate([{ name: 'Report', main: 'figure.png' }]), /existing .tex main file/)
  assert.throws(() => validate([{ name: 'Report', main: '../main.tex' }]), /Unsafe/)
  const edit = { name: 'Report', file: 'main.tex', before: 'default text', after: 'new wording' }
  assert.throws(() => validate([{ ...edit, file: 'figure.png' }]), /existing text file/)
  assert.throws(() => validate([{ ...edit, after: undefined }]), /exact before and after/)
  assert.throws(() => validate([{ ...edit, after: 'Δ'.repeat(33000) }]), /64 KiB/)
  assert.throws(() => validate([{ ...edit, before: 't' }]), /exactly once/)
  assert.throws(() => validate([{ ...edit, before: 'absent phrase' }]), /exactly once/)
  assert.throws(() => validate([{ ...edit, before: 'sample', after: 'invented' }]), /unresolved/)
  validate([{ ...edit, after: '' }])

  let builds = 0
  await assert.rejects(
    pdfBatch(
      base,
      { variants: [{ name: 'Valid' }, { ...edit, before: 'absent phrase' }] },
      async () => {
        builds++
        return pdf('output')
      },
      new AbortController().signal,
      () => {},
    ),
    /exactly once/,
  )
  assert.equal(builds, 0)
})

test('reject invalid, oversized and canceled output without returning artifacts', async () => {
  const base = fixture()
  const signal = new AbortController().signal
  const ignoreProgress = () => {}
  await assert.rejects(
    pdfBatch(base, { count: 1 }, async () => strToU8('text'), signal, ignoreProgress),
    /did not return a PDF/,
  )
  const oversized = new Uint8Array(4 * 1024 * 1024)
  oversized.set(pdf('output'))
  await assert.rejects(
    pdfBatch(base, { count: 25 }, async () => oversized, signal, ignoreProgress),
    /96 MiB/,
  )
  const controller = new AbortController()
  const reports = []
  let builds = 0
  const exported = pdfBatch(
    base,
    { variants: [{ name: 'One' }, { name: 'Two' }] },
    async () => {
      builds++
      await Promise.resolve()
      controller.abort()
      return pdf('interrupted')
    },
    controller.signal,
    (...step) => reports.push(step),
  )
  await assert.rejects(exported, { name: 'AbortError' })
  assert.deepEqual(reports, [[0, 2]])
  assert.equal(builds, 1)
})
