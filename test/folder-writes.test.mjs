import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFolderFile } from '../src/folderWrites.ts'

const content = new Uint8Array(260_137).fill(35)
const changed = content.slice()
changed[changed.length - 1] = 12
function folder(initial = new Uint8Array()) {
  const state = { stored: initial, writes: 0, aborts: 0 }
  const handle = {
    async getFile() {
      return new File([state.stored], 'revision.zip')
    },
    async createWritable(options) {
      assert.equal(options.mode, 'exclusive')
      state.beforeWrite?.()
      return {
        async write(bytes) {
          state.temp = bytes
          state.writes++
          state.afterWrite?.()
        },
        async close() {
          state.stored = state.corrupt ? changed : state.temp
        },
        async abort() {
          state.aborts++
        },
      }
    },
  }
  return {
    state,
    async getFileHandle() {
      return handle
    },
  }
}

test('a verified folder revision is idempotent and a different copy survives a retry', async () => {
  const target = folder()
  await writeFolderFile(target, 'revision.zip', content)
  await writeFolderFile(target, 'revision.zip', content)
  await assert.rejects(writeFolderFile(target, 'revision.zip', changed), /different file/)
  assert.equal(target.state.writes, 1)
  assert.deepEqual(target.state.stored, content)
})

test('a competing writer cannot be overwritten between opening a file and acquiring the writer', async () => {
  const target = folder()
  target.state.beforeWrite = () => {
    target.state.stored = changed
  }
  await assert.rejects(writeFolderFile(target, 'revision.zip', content), /different file/)
  assert.equal(target.state.writes, 0)
  assert.equal(target.state.aborts, 1)
  assert.deepEqual(target.state.stored, changed)
})

test('a same-length corrupted close fails verification, including in the final chunk', async () => {
  const target = folder()
  target.state.corrupt = true
  await assert.rejects(writeFolderFile(target, 'revision.zip', content), /Could not verify/)
})

test('a cancelled write is aborted before close and the placeholder remains retryable', async () => {
  const target = folder()
  const controller = new AbortController()
  target.state.afterWrite = () => controller.abort()
  await assert.rejects(writeFolderFile(target, 'revision.zip', content, controller.signal), {
    name: 'AbortError',
  })
  assert.equal(target.state.stored.length, 0)
  assert.equal(target.state.aborts, 1)
  await writeFolderFile(target, 'revision.zip', content)
  assert.deepEqual(target.state.stored, content)
})
