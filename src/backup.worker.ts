import { backup, restore } from './backup'
self.onmessage = ({ data }) => {
  try {
    if (data.bytes) self.postMessage({ value: restore(data.bytes, data.name) })
    else {
      const bytes = backup(data)
      self.postMessage({ value: bytes }, { transfer: [bytes.buffer] })
    }
  } catch (e) {
    self.postMessage({ error: (e as Error).message })
  }
}
