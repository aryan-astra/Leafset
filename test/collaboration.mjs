import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const errors = []
const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click()
const code = (p) => p.locator('dialog textarea[readonly]').inputValue()
async function pair(a, z, rejoin = false) {
  await click(a, 'Collaborate')
  await a.getByLabel('Display name').fill('Author')
  await click(
    a,
    (await a.getByRole('button', { name: 'Invite another editor' }).count())
      ? 'Invite another editor'
      : 'Invite to project',
  )
  if (rejoin) {
    await click(z, 'Collaborate')
    await click(z, 'Reconnect')
  } else {
    await click(z, 'Import')
    await click(z, 'Join live project')
  }
  await z.getByLabel('Display name').fill('Guest')
  await z.getByPlaceholder('Paste an invitation code').fill(await code(a))
  await click(z, 'Create reply')
  await a.getByPlaceholder('Reply code').fill(await code(z))
  const n = Number((await a.locator('button[aria-label=Collaborate] small').allTextContents())[0] || 0)
  await click(a, 'Approve sharing')
  await a.waitForFunction(
    (n) => Number(document.querySelector('button[aria-label=Collaborate] small')?.textContent) > n,
    n,
  )
  await a.getByText('Synced', { exact: true }).waitFor()
  await z.locator('.cm-content').waitFor()
  await click(a, 'Close')
  if (rejoin) await click(z, 'Close')
}
async function edit(p, text) {
  await p.locator('.cm-content').focus()
  await p.keyboard.press('Control+Home')
  await p.keyboard.insertText('% ' + text + '\n')
}
const verify = (p, text) =>
  p.waitForFunction((s) => document.querySelector('.cm-content')?.innerText.includes(s), text)
try {
  const a = await b.newPage(),
    z = await b.newPage(),
    c = await b.newPage()
  for (const p of [a, z, c]) {
    p.setDefaultTimeout(18000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(host + '/?demo=' + (p === a ? 'editor' : 'projects'))
  }
  await a.locator('.cm-content').waitFor()
  const recovered = await a.evaluate(async () => {
    const { LiveRoom } = await import('/src/LiveRoom.ts')
    const room = new LiveRoom(crypto.randomUUID())
    const original = {
      name: 'Safe',
      main: 'main.tex',
      engine: 'pdfLaTeX',
      files: { 'main.tex': 'valid' },
    }
    room.put(original)
    const other = new LiveRoom(room.data.id, room.data.state)
    const patch = other.data.put({ ...original, files: { ...original.files, '../invalid': '' } }, 'Peer')
    try {
      await room.receive({}, patch)
      return null
    } catch {
      room.put({ ...original, files: { 'main.tex': 'still editable' } })
      return new LiveRoom(room.data.id, room.data.state).data.read().files
    }
  })
  assert.deepEqual(recovered, { 'main.tex': 'still editable' })
  await pair(a, z)
  await a.evaluate(() => window.dispatchEvent(new Event('online')))
  const proposeName = async () => {
    await a.getByLabel('Message Leafset').fill('Rename project to Peer reviewed')
    await click(a, 'Send message')
    await a.getByText('Connected collaborators will receive this change.').waitFor()
  }
  await proposeName()
  await edit(z, 'Shared test')
  await verify(a, 'Shared test')
  await click(a, 'Confirm')
  await a.getByText(/The project changed. Discard this action/).waitFor()
  await click(a, 'Discard')
  await proposeName()
  await click(a, 'Confirm')
  await z.locator('.projectName', { hasText: 'Peer reviewed' }).waitFor()
  assert.equal(await z.locator('.turns').count(), 0)
  await verify(z, 'Shared test')
  await a.locator('.cm-content').focus()
  await a.keyboard.press('Control+z')
  assert.match(await a.locator('.cm-content').innerText(), /Shared test/)
  await click(a, 'Comments')
  await a.getByLabel('Comment', { exact: true }).fill('Check the notation')
  await click(a, 'Add comment')
  await click(z, 'Comments')
  await z.getByText('Check the notation', { exact: true }).waitFor()
  await click(z, 'Resolve')
  await click(z, 'Close')
  await a.getByText('Check the notation', { exact: true }).waitFor({ state: 'hidden' })
  await click(a, 'Close')
  await pair(a, c)
  await c.waitForFunction(
    () => document.querySelector('button[aria-label=Collaborate] small')?.textContent === '2',
  )
  await click(z, 'methods.tex')
  await edit(z, 'Shared methods')
  await click(c, 'methods.tex')
  await verify(c, 'Shared methods')
  await click(a, 'Back to projects')
  await z.waitForFunction(
    () => document.querySelector('button[aria-label=Collaborate] small')?.textContent === '1',
  )
  await edit(c, 'Host gone')
  await verify(z, 'Host gone')
  await click(c, 'Collaborate')
  await click(c, 'End session')
  await z.waitForFunction(() => !document.querySelector('button[aria-label=Collaborate] small'))
  await edit(c, 'Offline first')
  await click(z, 'main.tex')
  await edit(z, 'Offline second')
  await click(c, 'Back to projects')
  await c.locator('.project .openProject').first().click()
  await c.locator('.cm-content').waitFor()
  await pair(z, c, true)
  await verify(c, 'Offline second')
  await click(z, 'methods.tex')
  await verify(z, 'Offline first')
  assert.deepEqual(errors, [])
  console.log(
    'Three live editors, comments, multiple files, inviter departure, offline restart and merge passed',
  )
} catch (e) {
  for (const p of b.contexts().flatMap((c) => c.pages()))
    console.log((await p.locator('dialog').allInnerTexts()).join('').slice(-350))
  console.log(errors)
  throw e
} finally {
  await b.close()
}
