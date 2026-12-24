import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const compilerGate = Promise.withResolvers()
try {
  const p = await browser.newPage({ reducedMotion: 'reduce' })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(15000)
  await p.route('**/api/session', (r) => r.fulfill({ json: { status: 'disconnected', sharing: false } }))
  await p.route('**/core/busytex/busytex.wasm', async (r) => {
    await compilerGate.promise
    await r.continue()
  })
  await p.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value) => (window.testCopy = value) },
    }),
  )
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  await p.goto(host)
  await click('Continue locally')
  await click('Blank document')
  await click('Create project')
  await p.locator('.cm-content').waitFor()
  await click('Project settings')
  await click('Local agent · MCP')
  await click('Enable for this project')
  await click('Copy bearer token')
  const token = await p.evaluate(() => window.testCopy)
  assert.ok(token)
  assert.equal(
    await p.evaluate(() => JSON.stringify([sessionStorage, localStorage]).includes(window.testCopy)),
    false,
  )
  await click('Close')
  const post = (method, params, auth = token) =>
    fetch(host + '/mcp', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + auth,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
  const call = async (name, args = {}) =>
    (await (await post('tools/call', { name, arguments: args })).json()).result
  assert.equal((await post('initialize', {}, 'invalid')).status, 401)
  assert.equal(
    (await (await post('initialize', { protocolVersion: '2025-11-25' })).json()).result.serverInfo.name,
    'Leafset',
  )
  const names = (await (await post('tools/list')).json()).result.tools.map((t) => t.name)
  assert.deepEqual(names.sort(), [
    'list_files',
    'propose_edit',
    'read_text',
    'workspace_action',
    'workspace_state',
  ])
  const state = async () => JSON.parse((await call('workspace_state')).content[0].text)
  const control = (args) => call('workspace_action', args)
  assert.equal((await state()).active, 'main.tex')
  assert.equal((await control({ type: 'eval' })).isError, true)
  assert.equal((await control({ type: 'new_file', file: '../test.tex' })).isError, true)
  assert.equal((await control({ type: 'zoom', value: 135 })).isError, false)
  assert.equal((await state()).pdf.zoom, 135)
  assert.equal((await control({ type: 'pdf_batch', count: 10 })).isError, false)
  await p.getByText('Export 10 numbered PDF copies').waitFor()
  assert.equal((await state()).reviewPending, true)
  await click('Discard')
  assert.match((await state()).lastAction, /Discarded/)

  assert.match((await call('list_files')).content[0].text, /main.tex/)
  assert.equal((await call('read_text', { file: '../forbidden' })).isError, true)
  const file = 'main.tex',
    before = 'Start writing here.',
    after = 'An approved edit.'
  assert.ok((await call('read_text', { file })).content[0].text.includes(before))
  assert.equal((await call('propose_edit', { file, before, after })).isError, false)
  const review = p.getByRole('dialog', { name: 'Review agent edit' })
  await review.waitFor()
  assert.ok((await p.locator('.cm-content').innerText()).includes(before))
  await click('Discard proposal')
  assert.ok((await p.locator('.cm-content').innerText()).includes(before))
  assert.equal((await call('propose_edit', { file, before, after })).isError, false)
  await click('Build and apply')
  await review.getByRole('button', { name: 'Checking LaTeX…' }).waitFor()
  await p.keyboard.press('Escape')
  assert.ok(await review.isVisible(), 'The review stays open while its build is running')
  compilerGate.resolve()
  await p.waitForFunction(
    () => document.querySelector('.cm-content').innerText.includes('An approved edit.'),
    undefined,
    { timeout: 90000 },
  )
  await p.locator('.page canvas').first().waitFor()
  await p.locator('button[title="Fit width"]', { hasText: '135%' }).waitFor()
  assert.equal((await control({ type: 'zoom', value: 'out' })).isError, false)
  await p.locator('button[title="Fit width"]', { hasText: '120%' }).waitFor()
  assert.equal(
    (await control({ type: 'comment', file, line: 1, text: 'Review the title' })).isError,
    false,
  )
  await click('Confirm')
  await p.locator('dialog[open]').waitFor({ state: 'hidden' })
  assert.equal((await state()).comments, 1)
  assert.equal((await control({ type: 'panel', value: 'comments' })).isError, false)
  await p.getByText('Review the title', { exact: true }).waitFor()
  await click('Close')
  await click('Back to projects')
  await p.locator('.library').waitFor()
  assert.equal((await post('tools/list')).status, 401)
  assert.deepEqual(errors, [])
  console.log(
    'MCP authorization, text boundaries, rejection, approval, PDF build and access revocation passed.',
  )
} finally {
  compilerGate.resolve()
  await browser.close()
}
