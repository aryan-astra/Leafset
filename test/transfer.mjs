import { chromium } from 'playwright'
import { randomBytes, createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const a = await browser.newPage(),
    b = await browser.newPage({ viewport: { width: 340, height: 740 } })
  const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  const errors = []
  for (const p of [a, b]) {
    p.setDefaultTimeout(20000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(host + '/?demo=' + (p === a ? 'editor' : 'projects'))
  }
  const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click()
  await a.locator('.cm-content').waitFor()
  const bytes = randomBytes(1024 * 1024 + 47)
  const picker = a.waitForEvent('filechooser')
  await click(a, 'Attach files')
  await (
    await picker
  ).setFiles({ name: 'synthetic.bin', mimeType: 'application/octet-stream', buffer: bytes })
  await a.getByText('synthetic.bin', { exact: true }).first().waitFor()
  await click(a, 'Collaborate')
  await click(a, 'Send project copy')
  await click(a, 'Create invitation')
  await click(b, 'Import')
  await click(b, 'Receive project')
  const code = async (p) => p.locator('dialog textarea[readonly]').inputValue()
  const input = b.getByLabel('Paste project invitation')
  await input.fill('bad code')
  await click(b, 'Create reply')
  await b.locator('dialog [role=alert]').waitFor()
  await input.fill(await code(a))
  await click(b, 'Create reply')
  await a.getByLabel('Paste project reply').fill(await code(b))
  assert.equal(await b.getByText('Save as new project').count(), 0)
  await click(a, 'Approve and send')
  await a.getByText('Project delivered.').waitFor()
  await click(b, 'Save as new project')
  await b.getByText(/Added .*\(copy\) to Projects/).waitFor()
  const digest = await b.evaluate(async () => {
    const { library } = await import('/src/storage.ts')
    const copies = (await library()).filter((p) => p.name.endsWith('(copy)'))
    if (copies.length !== 1 || !copies[0].files['main.tex']) throw Error('Unexpected project')
    return Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', copies[0].files['synthetic.bin'])),
    )
  })
  assert.deepEqual(digest, Array.from(createHash('sha256').update(bytes).digest()))
  assert.deepEqual(errors, [])
  console.log('Invalid code, manual approval, chunked transfer and byte-exact 1 MiB asset passed')
} finally {
  await browser.close()
}
