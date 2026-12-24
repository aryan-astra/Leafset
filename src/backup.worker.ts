import { backup, fingerprint, restore } from './backup'
self.onmessage = async ({ data }) => {
  try {
    if (data.bytes) self.postMessage({ value: restore(data.bytes, data.name) })
    else {
      const bytes = backup(data)
      const value = data.fingerprint ? { bytes, digest: await fingerprint(data) } : bytes
      self.postMessage({ value }, { transfer: [bytes.buffer] })
    }
  } catch (e) {
    self.postMessage({ error: (e as Error).message })
  }
}
