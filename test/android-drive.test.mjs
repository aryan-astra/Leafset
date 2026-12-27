import assert from 'node:assert/strict'
import test from 'node:test'
import { androidDrive, chooseAndroidFolder, disconnectAndroidFolder } from '../src/androidDrive.ts'
import { project } from '../src/project.ts'
import { reconcile } from '../src/reconcile.ts'
import { encodeSync, decodeSync } from '../src/syncArchive.ts'

const account = crypto.randomUUID()
const display = 'ls2-display-0000000001-' + crypto.randomUUID() + '.json'
const revision = 'ls2-' + crypto.randomUUID() + '-' + '0'.repeat(32) + '-' + 'b'.repeat(32) + '.zip'
const chunk = 256 * 1024

function mock(t, intercept = () => {}) {
  const files = new Map()
  const events = []
  let stage, input, offset
  const channel = {
    postMessage(data) {
      const request = data instanceof ArrayBuffer ? { op: 'bytes', data } : JSON.parse(data)
      events.push(request.op)
      function handle() {
        const override = intercept(request)
        if (override) return override
        switch (request.op) {
          case 'choose':
            return { account }
          case 'list':
            return { files: [...files].map(([name, bytes]) => [name, bytes.length]) }
          case 'stage':
            stage = { name: request.name, bytes: new Uint8Array(request.size) }
            offset = 0
            break
          case 'bytes':
            assert.ok(data.byteLength <= chunk)
            stage.bytes.set(new Uint8Array(data), offset)
            offset += data.byteLength
            break
          case 'commit':
            assert.equal(offset, stage.bytes.length)
            files.set(stage.name, stage.bytes)
            stage = undefined
            break
          case 'cancel':
            stage = undefined
            break
          case 'read':
            input = files.get(request.name)
            offset = 0
            break
          case 'next':
            offset += chunk
            return input.slice(offset - chunk, offset).buffer
        }
        return {}
      }
      const result = handle()
      queueMicrotask(() =>
        channel.onmessage({ data: result instanceof ArrayBuffer ? result : JSON.stringify(result) }),
      )
    },
  }
  const previous = globalThis.window
  globalThis.window = { LeafsetFolder: channel }
  t.after(() => {
    if (previous) globalThis.window = previous
    else delete globalThis.window
  })
  return { files, events }
}

test('Android folder selection keeps opaque account identity across reconnects', async (t) => {
  const { events } = mock(t)
  assert.deepEqual(await chooseAndroidFolder(), { provider: 'folder', account })
  assert.equal((await chooseAndroidFolder(account)).account, account)
  await assert.rejects(chooseAndroidFolder(crypto.randomUUID()), /same sync folder/)
  await disconnectAndroidFolder(account)
  assert.deepEqual(events, ['choose', 'choose', 'choose', 'disconnect'])
})

test('Android picker cancellation and grant loss never start transfers', async (t) => {
  const { events } = mock(t, ({ op }) =>
    op === 'choose' ? { cancelled: true } : { error: 'Folder access lost.' },
  )
  await assert.rejects(chooseAndroidFolder(), { name: 'AbortError' })
  await assert.rejects(androidDrive(account, new AbortController().signal).list(), /Folder access lost/)
  assert.deepEqual(events, ['choose', 'list'])
})

test('Android folder sync round trips a verified ZIP with the shared reconciliation protocol', async (t) => {
  const { files } = mock(t)
  const drive = androidDrive(account, new AbortController().signal)
  const source = project('Synthetic', { 'main.tex': 'Sample', 'refs.bib': 'Reference' }, 'main.tex')
  const pulled = []
  const replica = () => ({
    cursors: {},
    save() {},
    encode: encodeSync,
    decode: decodeSync,
    starred: () => true,
    busy: () => false,
    store: async (copy, star) => pulled.push({ copy, star }),
  })
  assert.equal((await reconcile(drive, await drive.list(), [source], replica())).sent, 1)
  assert.equal(files.size, 1)
  assert.equal((await reconcile(drive, await drive.list(), [], replica())).pulled, 1)
  assert.deepEqual(pulled[0].copy.files, source.files)
  assert.equal(pulled[0].copy.id, source.id)
  assert.equal(pulled[0].star, true)
})

test('Android serializes concurrent transfers and validates each binary slice', async (t) => {
  const { events } = mock(t)
  const drive = androidDrive(account, new AbortController().signal)
  const large = new Uint8Array(chunk * 2 + 1).fill(19)
  const settings = new TextEncoder().encode('{"theme":"cosmos"}')
  await Promise.all([drive.put(revision, large), drive.put(display, settings)])
  const values = await Promise.all((await drive.list()).map(drive.read))
  assert.deepEqual(values, [large, settings])
  assert.deepEqual(events.slice(0, 6), ['stage', 'bytes', 'bytes', 'bytes', 'commit', 'stage'])
})

test('A paused transfer discards its stage before the next sync', async (t) => {
  const controller = new AbortController()
  const { files, events } = mock(t, ({ op }) => {
    if (op === 'bytes') controller.abort()
  })
  const drive = androidDrive(account, controller.signal)
  await assert.rejects(drive.put(display, new Uint8Array(5)), { name: 'AbortError' })
  assert.deepEqual(events, ['stage', 'bytes', 'cancel'])
  assert.equal(files.size, 0)
})

test('Android refuses invalid sync names, oversized files and truncated reads', async (t) => {
  const { events } = mock(t, ({ op }) => op === 'next' && new ArrayBuffer(1))
  const drive = androidDrive(account, new AbortController().signal)
  await assert.rejects(drive.put('../' + revision, new Uint8Array(3)), /Invalid/)
  await assert.rejects(drive.put(display, new Uint8Array(65537)), /oversized/)
  await assert.rejects(drive.read({ name: revision, size: 48 * 1024 * 1024 + 1 }), /oversized/)
  assert.ok(!events.includes('stage') && !events.includes('read'))
  await assert.rejects(drive.read({ name: revision, size: 2 }), /Incomplete/)
})
