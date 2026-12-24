import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const a = await b.newPage(),
    z = await b.newPage({ viewport: { width: 390, height: 730 } })
  const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click()
  const errors = []
  for (const p of [a, z]) {
    p.setDefaultTimeout(15000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto('http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187) + '/?demo=editor')
    await p.locator('.cm-content').waitFor()
    await click(p, 'Collaborate')
  }
  const code = async (p) => {
    await p.waitForFunction(() => document.querySelector('dialog textarea[readonly]')?.value)
    return p.locator('dialog textarea[readonly]').inputValue()
  }
  await click(a, 'Invite to main.tex')
  await z.getByPlaceholder('Paste an invitation code').fill(await code(a))
  await click(z, 'Join as a new file')
  await a.getByPlaceholder('Reply code').fill(await code(z))
  await click(a, 'Approve sharing')
  await z.locator('dialog').waitFor({ state: 'hidden' })
  await click(a, 'Close')
  await z.locator('.cm-content').focus()
  await z.keyboard.press('Control+Home')
  await z.keyboard.insertText('% Shared test\n')
  await a.waitForFunction(() => document.querySelector('.cm-content').innerText.includes('Shared test'))
  await a.locator('.cm-content').focus()
  await a.keyboard.press('Control+z')
  assert.match(await a.locator('.cm-content').innerText(), /Shared test/)
  await click(a, 'Comments')
  await a.getByLabel('Comment', { exact: true }).fill('Check the notation')
  await click(a, 'Add comment')
  await click(z, 'Comments')
  await z.getByText('Check the notation', { exact: true }).waitFor()
  await click(z, 'Resolve')
  await a.getByText('Check the notation', { exact: true }).waitFor({ state: 'hidden' })
  await click(a, 'Close')
  await click(a, 'Collaborate')
  await click(a, 'End session')
  assert.deepEqual(errors, [])
  console.log('Shared source, comments, resolution and disconnect passed')
} finally {
  await b.close()
}
