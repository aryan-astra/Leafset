import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const errors = []
const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click()
const code = (p) => p.locator('dialog textarea[readonly]').inputValue()
async function pair(a, z, rejoin = false, slowJoin = false) {
  await click(a, 'Collaborate')
  await a.getByLabel('Display name').fill('Author')
  await click(
    a,
    (await a.getByRole('button', { name: 'Invite another editor' }).count())
      ? 'Invite another editor'
      : 'Invite to project',
  )
  if (rejoin) {
    await z.setViewportSize({ width: 390, height: 844 })
    await click(z, 'Collaborate')
    await click(z, 'Reconnect')
    assert.ok(await z.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  } else {
    await click(z, 'Import')
    await click(z, 'Join live project')
  }
  await z.getByLabel('Display name').fill('Guest')
  await z.getByPlaceholder('Paste an invitation code').fill(await code(a))
  if (slowJoin) {
    await z.evaluate(async () => {
      const { LiveRoom } = await import('/src/LiveRoom.ts')
      const receive = LiveRoom.prototype.receive
      const send = RTCDataChannel.prototype.send
      const put = IDBObjectStore.prototype.put
      window.saves = { received: 0, acks: 0 }
      LiveRoom.prototype.receive = function (...args) {
        window.saves.received++
        return receive.apply(this, args)
      }
      RTCDataChannel.prototype.send = function (message) {
        if (typeof message === 'string' && JSON.parse(message).type === 'ack') window.saves.acks++
        return send.call(this, message)
      }
      IDBObjectStore.prototype.put = function (value, ...args) {
        if (value.shared) {
          const tx = this.transaction
          const complete = tx.oncomplete
          tx.oncomplete = (event) => {
            window.release = () => {
              delete window.release
              complete.call(tx, event)
            }
          }
        }
        return put.call(this, value, ...args)
      }
      window.restore = () => {
        LiveRoom.prototype.receive = receive
        RTCDataChannel.prototype.send = send
        IDBObjectStore.prototype.put = put
      }
    })
  }
  await click(z, 'Create reply')
  await a.getByPlaceholder('Reply code').fill(await code(z))
  const n = Number((await a.locator('button[aria-label=Collaborate] small').allTextContents())[0] || 0)
  await click(a, 'Approve sharing')
  await a.waitForFunction(
    (n) => Number(document.querySelector('button[aria-label=Collaborate] small')?.textContent) > n,
    n,
  )
  if (slowJoin) {
    await z.waitForFunction(() => window.release)
    await click(a, 'Close')
    await edit(a, 'Edited during join')
    await z.waitForFunction(() => window.saves.received >= 2)
    await z.evaluate(() => window.release())
    await z.waitForFunction(() => window.release)
    assert.equal(await z.evaluate(() => window.saves.acks), 0)
    await z.evaluate(() => window.release())
    await verify(z, 'Edited during join')
    await z.waitForFunction(() => window.saves.acks >= 2)
    await edit(a, 'Edited after join')
    await z.waitForFunction(() => window.release)
    await z.locator('button[aria-label=Collaborate][title="Syncing…"]').waitFor()
    await z.evaluate(() => {
      window.restore()
      window.release()
    })
    await verify(z, 'Edited after join')
    await click(a, 'Collaborate')
  }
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
    p.setDefaultTimeout(Number(process.env.LEAFSET_TEST_TIMEOUT || 18000))
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route(
      (url) => url.origin !== host,
      (route) => route.abort(),
    )
    await p.route('**/api/repository', (route) => route.fulfill({ status: 404 }))
    await p.goto(host + '/?demo=' + (p === a ? 'editor' : 'projects'), { waitUntil: 'domcontentloaded' })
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
  const repaired = await a.evaluate(async () => {
    const { LiveRoom } = await import('/src/LiveRoom.ts')
    const sender = new LiveRoom(crypto.randomUUID())
    const edit = (text) =>
      sender.data.put(
        { name: 'Relay', main: 'main.tex', engine: 'pdfLaTeX', files: { 'main.tex': text } },
        'Peer',
      )
    edit('one')
    const receiver = new LiveRoom(sender.data.id, sender.data.state)
    const downstream = new LiveRoom(sender.data.id, sender.data.state)
    let requests = 0
    receiver.save = async () => true
    const helper = {
      id: 'other',
      ready: true,
      control: () => requests++,
      update: (bytes) => downstream.data.merge(bytes),
    }
    receiver.peers.add(helper)
    const first = edit('one two')
    downstream.data.merge(first)
    await receiver.receive({}, edit('one two three'))
    const waiting = receiver.waiting
    // The editor that supplied the missing prefix also needs the delayed suffix.
    await receiver.receive(helper, first)
    return [requests, waiting, receiver.waiting, downstream.data.read().files['main.tex']]
  })
  assert.deepEqual(repaired, [1, true, false, 'one two three'])
  const cancelled = await a.evaluate(async () => {
    const { LiveRoom } = await import('/src/LiveRoom.ts')
    const host = new LiveRoom(crypto.randomUUID())
    host.put({ name: 'Cancel', main: 'main.tex', engine: 'pdfLaTeX', files: { 'main.tex': 'one' } })
    const guest = new LiveRoom(host.data.id, host.data.state)
    try {
      await guest.pair(await host.pair())
      guest.cancel()
      return guest.peers.size
    } finally {
      guest.close()
      host.close()
    }
  })
  assert.equal(cancelled, 0)
  await pair(a, z, false, true)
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
