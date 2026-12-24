import * as Y from 'yjs'

const limit = 2 * 1024 * 1024
export type Note = { id: string; author: string; line: number; quote: string; body: string }
export class WritingRoom {
  private doc = new Y.Doc()
  private source = this.doc.getText('source')
  private discussion = this.doc.getArray<Note>('discussion')
  private peers = new Set<RTCDataChannel>()
  private connections = new Set<RTCPeerConnection>()
  private pending?: RTCPeerConnection
  private received = false
  constructor(
    readonly hosting: boolean,
    private receive: (source: string, notes: Note[], initial: boolean) => void,
    private status: (n: number, message: string) => void,
  ) {
    this.doc.on('update', (bytes: Uint8Array, origin: unknown) => {
      for (const peer of this.peers) if (!origin) this.send(peer, bytes)
    })
  }
  private send(peer: RTCDataChannel, bytes: Uint8Array) {
    if (peer.readyState !== 'open') return
    if (bytes.length > limit || peer.bufferedAmount > limit * 2) {
      peer.close()
      return
    }
    peer.send(String(bytes.length))
    for (let i = 0; i < bytes.length; i += 12000) peer.send(bytes.slice(i, i + 12000))
  }
  private attach(peer: RTCDataChannel) {
    peer.binaryType = 'arraybuffer'
    let buffer = new Uint8Array(),
      offset = 0
    peer.onopen = () => {
      this.peers.add(peer)
      if (this.hosting) this.send(peer, Y.encodeStateAsUpdate(this.doc))
      this.status(this.peers.size, 'Connected')
    }
    peer.onclose = () => {
      this.peers.delete(peer)
      this.status(this.peers.size, 'A peer disconnected. Later changes stay with connected editors.')
    }
    peer.onmessage = ({ data }) => {
      try {
        if (typeof data === 'string') {
          if (offset !== buffer.length || !/^\d{1,7}$/.test(data) || Number(data) > limit) throw Error()
          buffer = new Uint8Array(Number(data))
          offset = 0
          return
        }
        if (!(data instanceof ArrayBuffer) || !data.byteLength) throw Error()
        buffer.set(new Uint8Array(data), offset)
        offset += data.byteLength
        if (offset !== buffer.length) return
        Y.applyUpdate(this.doc, buffer, peer)
        const body = this.source.toString()
        if (body.length > limit || this.discussion.length > 500) throw Error()
        const notes = this.discussion
          .toArray()
          .filter(
            (n) =>
              n &&
              [n.id, n.author, n.quote, n.body].every(
                (s) => typeof s === 'string' && s.length <= 2000,
              ) &&
              Number.isSafeInteger(n.line),
          )
        for (const other of this.peers) if (other !== peer) this.send(other, buffer)
        this.receive(body, notes, !this.received && !this.hosting)
        this.received = true
      } catch {
        peer.close()
        this.status(this.peers.size, 'Stopped receiving an invalid or oversized update.')
      }
    }
  }
  put(value: string) {
    if (!this.hosting && !this.received) return
    const old = this.source.toString()
    if (old === value) return
    let from = 0,
      end = 0
    while (from < old.length && old[from] === value[from]) from++
    while (
      end < Math.min(old.length, value.length) - from &&
      old[old.length - end - 1] === value[value.length - end - 1]
    )
      end++
    this.doc.transact(() => {
      this.source.delete(from, old.length - from - end)
      this.source.insert(from, value.slice(from, value.length - end))
    })
  }
  comment(note: Note) {
    this.discussion.push([note])
  }
  resolve(id: string) {
    const i = this.discussion.toArray().findIndex((n) => n.id === id)
    if (i >= 0) this.discussion.delete(i, 1)
  }
  private parse(code: string, type: 'offer' | 'answer') {
    if (code.length > 32000) throw Error()
    const sdp = atob(code.trim())
    if (!sdp.includes('m=application') || /^m=(?!application)/m.test(sdp)) throw Error()
    return { type, sdp }
  }
  async pair(invitation?: string) {
    const pc = new RTCPeerConnection({ iceServers: [] })
    this.connections.add(pc)
    this.pending = pc
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.status(this.peers.size, 'Connection failed. Try the same network and a new invitation.')
        pc.close()
      }
    }
    if (this.hosting) {
      this.attach(pc.createDataChannel('leafset'))
      await pc.setLocalDescription(await pc.createOffer())
    } else {
      pc.ondatachannel = (e) => this.attach(e.channel)
      await pc.setRemoteDescription(this.parse(invitation || '', 'offer'))
      await pc.setLocalDescription(await pc.createAnswer())
    }
    if (pc.iceGatheringState !== 'complete')
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 4000)
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            clearTimeout(timer)
            resolve()
          }
        }
      })
    return btoa(pc.localDescription!.sdp)
  }
  async approve(code: string) {
    if (!this.pending || !this.hosting) throw Error()
    await this.pending.setRemoteDescription(this.parse(code, 'answer'))
    this.pending = undefined
  }
  close() {
    this.connections.forEach((pc) => pc.close())
    this.doc.destroy()
  }
}
