import { record } from './diagnostics.ts'
import { PeerSession } from './PeerSession'
import { SharedDocument, type SharedFields } from './SharedDocument'
import type { SharedState } from './project'

const prefix = 'Leafset-live-1/',
  limit = 56 * 1024 * 1024
export function invitationId(code: string) {
  const [id, sdp, ...other] = code.trim().slice(prefix.length).split('/')
  if (!code.trim().startsWith(prefix) || !sdp || !/^[a-f0-9-]{36}$/.test(id) || code.length > 33000)
    throw Error('Use a live project invitation from Leafset.')
  return { id, offer: [sdp, ...other].join('/') }
}
export type Network = { iceServers: RTCIceServer[]; alias: string }
export function network(
  alias: string,
  stun: string,
  turn: string,
  username: string,
  credential: string,
): Network {
  const iceServers: RTCIceServer[] = []
  if (stun) {
    if (!/^stuns?:[\w.:-]+$/.test(stun)) throw Error('Check the STUN address.')
    iceServers.push({ urls: stun })
  }
  if (turn) {
    if (!/^turns?:[\w.:-]+(\?transport=(tcp|udp))?$/.test(turn) || !username || !credential)
      throw Error('Enter a valid TURN address, username and password.')
    iceServers.push({ urls: turn, username, credential })
  }
  return { iceServers, alias: alias.trim().slice(0, 48) || 'Editor' }
}
type Message = {
  type: string
  id?: string
  room?: string
  alias?: string
  vector?: number[]
  seq?: number
  length?: number
  from?: string
  to?: string
  offer?: string
  answer?: string
}
type Packet = { bytes: Uint8Array; seq: number; sent: number }
class Link extends PeerSession {
  id = ''
  alias = ''
  ack = 0
  sent = 0
  ready = false
  private channelRef?: RTCDataChannel
  private queue: Packet[] = []
  constructor(
    private room: LiveRoom,
    host: boolean,
    readonly secondary = false,
  ) {
    super(host, 'leafset-live-1', room.config.iceServers)
  }
  protected onFailure() {
    this.drop()
  }
  drop() {
    if (this.closed) return
    this.close()
    this.room.lost(this)
  }
  control(msg: Message) {
    if (this.channelRef?.readyState !== 'open') return
    try {
      this.channelRef.send(JSON.stringify(msg))
    } catch {
      this.drop()
    }
  }
  update(bytes: Uint8Array) {
    if (bytes.length > limit || this.queue.length > 1000) return this.drop()
    this.queue.push({ bytes, sent: 0, seq: ++this.sent })
    this.pump()
  }
  private pump = () => {
    const c = this.channelRef
    if (c?.readyState !== 'open') return
    try {
      while (this.queue.length && c.bufferedAmount < 256 * 1024) {
        const p = this.queue[0]
        if (!p.sent) this.control({ type: 'begin', length: p.bytes.length, seq: p.seq })
        const part = p.bytes.slice(p.sent, p.sent + 12000)
        c.send(part)
        p.sent += part.length
        if (p.sent === p.bytes.length) this.queue.shift()
      }
    } catch {
      this.drop()
    }
  }
  protected attach(peer: RTCDataChannel) {
    this.channelRef = peer
    peer.binaryType = 'arraybuffer'
    peer.bufferedAmountLowThreshold = 64000
    peer.onbufferedamountlow = this.pump
    peer.onclose = peer.onerror = () => this.drop()
    peer.onopen = () =>
      this.control({
        type: 'hello',
        id: this.room.me,
        room: this.room.data.id,
        alias: this.room.config.alias,
        vector: Array.from(this.room.data.vector()),
      })
    let receiving: Uint8Array | undefined,
      offset = 0,
      seq = 0
    peer.onmessage = ({ data }) => {
      if (this.closed) return
      try {
        if (typeof data === 'string') {
          if (data.length > 64000) throw Error()
          const m: Message = JSON.parse(data)
          if (m.type === 'hello') {
            if (
              this.id ||
              m.room !== this.room.data.id ||
              !m.id ||
              !/^[\da-f-]{36}$/.test(m.id) ||
              !Array.isArray(m.vector) ||
              typeof m.alias !== 'string'
            )
              throw Error()
            this.id = m.id
            this.alias = m.alias.slice(0, 48)
            this.room.connected(this, new Uint8Array(m.vector))
          } else if (!this.id) throw Error()
          else if (m.type === 'vector' && Array.isArray(m.vector)) {
            this.update(this.room.data.diff(new Uint8Array(m.vector)))
          } else if (m.type === 'begin') {
            if (
              receiving ||
              !m.length ||
              !Number.isSafeInteger(m.length) ||
              m.length > limit ||
              m.seq !== seq + 1
            )
              throw Error()
            receiving = new Uint8Array(m.length)
            offset = 0
            seq++
            this.ready = false
            this.room.changed()
          } else if (m.type === 'ack') {
            if (!Number.isInteger(m.seq) || m.seq! <= 0 || m.seq! > this.sent) throw Error()
            this.ack = Math.max(this.ack, m.seq!)
            this.room.changed()
          } else
            this.room
              .signal(this, m)
              .catch(() =>
                this.room.warning(
                  'Direct links between some editors are unavailable. Keep the inviter online.',
                ),
              )
          return
        }
        if (
          !receiving ||
          !(data instanceof ArrayBuffer) ||
          data.byteLength !== Math.min(12000, receiving.length - offset)
        )
          throw Error()
        receiving.set(new Uint8Array(data), offset)
        offset += data.byteLength
        if (offset === receiving.length) {
          const update = receiving,
            serial = seq
          receiving = undefined
          this.room
            .receive(this, update)
            .then((saved) => {
              if (!saved || this.closed) return
              if (serial === seq) this.ready = true
              this.control({ type: 'ack', seq: serial })
              this.room.changed()
            })
            .catch(() => this.drop())
        }
      } catch {
        this.drop()
      }
    }
  }
}
export class LiveRoom {
  readonly me = crypto.randomUUID()
  data: SharedDocument
  private peers = new Set<Link>()
  private pending?: Link
  private mesh = new Map<string, Link>()
  config: Network = { alias: 'Editor', iceServers: [] }
  message = ''
  changed = () => {}
  save: (fields: SharedFields | undefined) => Promise<boolean> = async () => false
  constructor(id: string, state?: SharedState) {
    this.data = new SharedDocument(id, state)
  }
  get online() {
    return [...this.peers].filter((p) => p.id)
  }
  get waiting() {
    return this.online.some((p) => this.data.pending || !p.ready || p.ack !== p.sent)
  }
  warning(text: string) {
    this.message = text
    this.changed()
  }
  private create(host: boolean, secondary = false) {
    const link = new Link(this, host, secondary)
    this.peers.add(link)
    return link
  }
  async pair(code?: string) {
    if (this.pending) throw Error('Finish or cancel your previous invitation.')
    const link = this.create(!code)
    this.pending = link
    try {
      const result = await link.pair(code ? invitationId(code).offer : undefined)
      return code ? result : prefix + this.data.id + '/' + result
    } catch (e) {
      record('collaboration', e)
      if (this.pending === link) this.pending = undefined
      link.close()
      this.peers.delete(link)
      throw e
    }
  }
  async approve(answer: string) {
    if (!this.pending) throw Error()
    await this.pending.approve(answer)
    this.pending = undefined
  }
  cancel() {
    if (this.pending) {
      this.pending.close()
      this.peers.delete(this.pending)
      this.pending = undefined
    }
  }
  connected(peer: Link, vector: Uint8Array) {
    if (this.pending === peer) this.pending = undefined
    if (peer.id === this.me || this.online.some((p) => p !== peer && p.id === peer.id))
      return peer.drop()
    record('joined')
    this.mesh.delete(peer.id)
    peer.update(this.data.diff(vector))
    // Introduce the two guests over the already authorized channel so that
    // other editors can stay together if their inviter leaves.
    if (peer.hosting && !peer.secondary)
      for (const other of this.online)
        if (other !== peer) peer.control({ type: 'introduce', to: other.id })
    this.warning('')
  }
  async signal(via: Link, m: Message) {
    if (!m.to || !/^[a-f0-9-]{36}$/.test(m.to)) return
    if (m.type === 'introduce') {
      if (
        via.hosting ||
        this.online.some((p) => p.id === m.to) ||
        this.mesh.has(m.to) ||
        this.peers.size >= 12
      )
        return
      const link = this.create(true, true)
      this.mesh.set(m.to, link)
      via.control({ type: 'route', to: m.to, offer: await link.pair() })
    } else if (m.type === 'route') {
      const target = this.online.find((p) => p.id === m.to)
      if (target && target !== via)
        target.control({ type: 'negotiate', to: m.to, from: via.id, offer: m.offer, answer: m.answer })
    } else if (m.type === 'negotiate' && m.from && m.to === this.me) {
      if (m.offer && !this.online.some((p) => p.id === m.from) && this.peers.size < 12) {
        const link = this.create(false, true)
        via.control({ type: 'route', to: m.from, answer: await link.pair(m.offer) })
      } else if (m.answer) await this.mesh.get(m.from)?.approve(m.answer)
    }
  }
  lost(peer: Link) {
    this.peers.delete(peer)
    if (peer === this.pending) this.pending = undefined
    this.warning(
      peer.id
        ? 'An editor went offline. Reconnect to exchange later changes.'
        : 'Connection failed. Check the code or try a TURN relay.',
    )
  }
  put(fields: SharedFields) {
    const bytes = this.data.put(fields, this.config.alias)
    if (bytes) {
      for (const peer of this.online) peer.update(bytes)
      this.changed()
    }
    return !!bytes
  }
  async receive(peer: Link, bytes: Uint8Array) {
    const checkpoint = this.data.state
    const missing = this.data.pending ? this.data.vector() : undefined
    let next: SharedFields | undefined
    try {
      next = this.data.merge(bytes)
    } catch {
      record('collaboration', 'invalid update')
      this.close()
      // Yjs can commit a transaction before the project schema check rejects it.
      this.data = new SharedDocument(checkpoint.id, checkpoint.updates.length ? checkpoint : undefined)
      this.warning('An invalid update stopped sharing. Your last valid local version is intact.')
      throw Error()
    }
    // A relayed edit can overtake its dependencies on a different link.
    // Request gaps once, then forward everything that became applicable.
    if (this.data.pending && !missing) this.resync()
    if (next) {
      const applied = missing ? this.data.diff(missing) : bytes
      for (const other of this.online) if (other !== peer || missing) other.update(applied)
    }
    this.data.lastSync = Date.now()
    const ok = await this.save(next)
    if (!ok) this.warning('Could not save a shared update locally. Keep this tab open.')
    return ok
  }
  resync() {
    if (!this.data.ready) return
    const vector = Array.from(this.data.vector())
    for (const peer of this.online) peer.control({ type: 'vector', vector })
  }
  async drain() {
    const before = Date.now(),
      count = this.online.length
    while (this.waiting && Date.now() - before < 6500) await new Promise((r) => setTimeout(r, 50))
    return !this.waiting && this.online.length === count
  }
  close() {
    this.peers.forEach((p) => p.close())
    this.peers.clear()
    this.mesh.clear()
    this.pending = undefined
  }
}
