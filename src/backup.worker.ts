import { backup, fingerprint, restore } from './backup'
import { decodeSync, encodeSync } from './syncArchive'
self.onmessage = async ({ data }) => {
  try {
    if (data.task === 'encode') {
      const value = await encodeSync(data.project, data.id, data.parent, data.starred)
      self.postMessage({ value }, { transfer: [value.bytes.buffer] })
    } else if (data.task === 'decode') {
      self.postMessage({ value: await decodeSync(data.bytes, data.id, data.parent, data.version) })
    } else if (data.bytes) self.postMessage({ value: restore(data.bytes, data.name) })
    else {
      const bytes = backup(data)
      const value = data.fingerprint ? { bytes, digest: await fingerprint(data) } : bytes
      self.postMessage({ value }, { transfer: [bytes.buffer] })
    }
  } catch (e) {
    self.postMessage({ error: (e as Error).message })
  }
}
