import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Compiler } from '../src/compile.ts'

const paper = { main: 'main.tex', files: { 'main.tex': 'Text' }, engine: 'pdfLaTeX' }
const pdf = new TextEncoder().encode('%PDF-1.7\n%%EOF')

function setup(t, project = paper) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const init = Promise.withResolvers()
  const job = Promise.withResolvers()
  globalThis.window = globalThis
  globalThis.Worker = class {
    terminated = false
    postMessage(data) {
      if (data.busytex_js) init.resolve(this)
      else job.resolve(data)
    }
    send(data) {
      this.onmessage({ data })
    }
    terminate() {
      this.terminated = true
    }
  }
  t.after(() => {
    delete globalThis.window
    delete globalThis.Worker
  })
  const compiler = new Compiler()
  const building = compiler.build(project)
  return { compiler, building, init: init.promise, job: job.promise }
}

for (const [line, bibtex, biber, rerun] of [
  ['50\\% of work \\cite{x} \\bibliography{refs}', true, false, true],
  ['50\\% \\addbibresource{refs.bib}', false, true, true],
  ['Text\\\\% \\addbibresource{refs.bib} \\ref{x}', false, false, false],
  ['Text \\% % \\bibliography{refs}', false, false, false],
]) {
  test('recognizes TeX comments when selecting build passes for ' + line, async (t) => {
    const { compiler, init, job, building } = setup(t, { ...paper, files: { 'main.tex': line } })
    const worker = await init
    worker.send({ initialized: true })
    const options = await job
    worker.send({ exit_code: 0, pdf })
    await building
    compiler.stop()
    assert.deepEqual([options.bibtex, options.biber, options.rerun], [bibtex, biber, rerun])
  })
}

test('loading the local engine leaves a full build window and disables remote and shell helpers', async (t) => {
  const { compiler, init, job, building } = setup(t)
  const worker = await init
  t.mock.timers.tick(80000)
  worker.send({ initialized: true })
  const options = await job
  assert.equal(options.shell_escape, false)
  assert.equal(options.remote_endpoint, '')
  t.mock.timers.tick(74000)
  worker.send({ exit_code: 0, pdf })
  assert.deepEqual((await building).pdf, pdf)
  compiler.stop()
})

test('stopping during initialization cancels promptly and never compiles the document', async (t) => {
  const { compiler, init, building } = setup(t)
  const worker = await init
  compiler.stop()
  await assert.rejects(building, /Build stopped/)
  assert.equal(worker.terminated, true)
})

test('a slow document still times out and releases its worker', async (t) => {
  const { init, job, building } = setup(t)
  const worker = await init
  worker.send({ initialized: true })
  await job
  t.mock.timers.tick(75000)
  await assert.rejects(building, /Build timed out after 75 seconds/)
  assert.equal(worker.terminated, true)
})
