import { PeerSession } from './PeerSession'
import { maxBackup } from './backup'
const chunk = 12000
const label = 'leafset-project-1'
export class Transfer extends PeerSession {
  private done = false
  private timeout?: ReturnType<typeof setTimeout>
  constructor(
    private outgoing: Uint8Array | undefined,
    private progress: (n: number) => void,
    private finish: (bytes?: Uint8Array) => void,
    private fail: () => void,
  ) {
    super(!!outgoing, label)
    this.reset()
  }
  private reset() {
    clearTimeout(this.timeout)
    this.timeout = setTimeout(() => this.onFailure(), 180000)
  }
  close() {
    clearTimeout(this.timeout)
    super.close()
  }
  protected onFailure() {
    if (this.closed || this.done) return
    this.close()
    this.fail()
  }
  protected attach(peer: RTCDataChannel) {
    peer.binaryType = 'arraybuffer'
    peer.onclose = peer.onerror = () => this.onFailure()
    const send = this.outgoing
    let bytes: Uint8Array | undefined,
      offset = 0,
      percent = -1
    const report = (total: number) => {
      const n = Math.floor((offset * 100) / total)
      if (n !== percent) {
        this.reset()
        this.progress(n)
        percent = n
      }
    }
    if (send) {
      const pump = () => {
        if (this.closed || this.done) return
        try {
          while (offset < send.length && peer.bufferedAmount < 256 * 1024) {
            const frame = send.slice(offset, offset + chunk)
            peer.send(frame)
            offset += frame.length
          }
          report(send.length)
        } catch {
          this.onFailure()
        }
      }
      peer.bufferedAmountLowThreshold = 64000
      peer.onbufferedamountlow = pump
      peer.onopen = () => {
        if (!this.closed) {
          peer.send(String(send.length))
          pump()
        }
      }
    }
    peer.onmessage = ({ data }) => {
      if (this.done || this.closed) return
      try {
        if (send) {
          if (data !== 'received' || offset !== send.length) throw Error()
        } else {
          if (!bytes) {
            if (
              typeof data !== 'string' ||
              !/^\d{1,8}$/.test(data) ||
              Number(data) < 1 ||
              Number(data) > maxBackup
            )
              throw Error()
            bytes = new Uint8Array(Number(data))
            report(bytes.length)
            return
          }
          if (
            !(data instanceof ArrayBuffer) ||
            data.byteLength !== Math.min(chunk, bytes.length - offset)
          )
            throw Error()
          bytes.set(new Uint8Array(data), offset)
          offset += data.byteLength
          report(bytes.length)
          if (offset < bytes.length) return
          peer.send('received')
        }
        this.done = true
        clearTimeout(this.timeout)
        this.finish(bytes)
        if (send) this.close()
      } catch {
        this.onFailure()
      }
    }
  }
}
