export abstract class PeerSession {
  private connections = new Set<RTCPeerConnection>()
  private pending?: RTCPeerConnection
  protected closed = false
  constructor(
    readonly hosting: boolean,
    private channel: string,
  ) {}
  protected abstract onFailure(): void
  protected abstract attach(peer: RTCDataChannel): void
  private parse(code: string, type: 'offer' | 'answer') {
    if (code.length > 32000) throw Error()
    const sdp = atob(code.trim())
    if (!sdp.includes('m=application') || /^m=(?!application)/m.test(sdp)) throw Error()
    return { type, sdp }
  }
  async pair(invitation?: string) {
    if (this.closed) throw Error()
    const pc = new RTCPeerConnection({ iceServers: [] })
    this.connections.add(pc)
    this.pending = pc
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.onFailure()
        pc.close()
      }
    }
    if (this.hosting) {
      this.attach(pc.createDataChannel(this.channel))
      await pc.setLocalDescription(await pc.createOffer())
    } else {
      let accepted = false
      pc.ondatachannel = ({ channel }) => {
        if (accepted || channel.label !== this.channel) {
          channel.close()
          return
        }
        accepted = true
        this.attach(channel)
      }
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
    this.closed = true
    this.connections.forEach((pc) => pc.close())
  }
}
