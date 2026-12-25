// One capability per approved window. No public HTTP listener or cross-origin API cookies.
export const localOrigin = 'http://127.0.0.1:4173'
export const webOrigin = 'https://leafset.pages.dev'
export const planChannel = 'leafset-chatgpt'
export function notifyPlanChange() {
  if (typeof BroadcastChannel !== 'function') return
  const channel = new BroadcastChannel(planChannel)
  channel.postMessage('changed')
  channel.close()
}
export const purposes = {
  plan: 'ChatGPT',
  models: 'AI connections',
  storage: 'Cloud storage',
  agent: 'Local agent · MCP',
}
export type Purpose = keyof typeof purposes
type Body = Record<string, unknown>
export function purposeFor(route: string, body: Body): Purpose {
  switch (route) {
    case 'models':
    case 'session':
      return 'plan'
    case 'ask':
    case 'edit':
      return Object.hasOwn(body, 'credential') && body.credential !== undefined ? 'models' : 'plan'
    case 'transcribe':
    case 'sarvam-tool':
    case 'add-key':
    case 'check-key':
    case 'restore-links':
      return 'models'
    case 'start-auth':
      return body.provider === 'Drive' ? 'storage' : 'models'
    case 'stop-auth':
    case 'auth-result':
    case 'forget':
      return body.storage === true ? 'storage' : 'models'
    case 'agent-start':
    case 'agent-next':
    case 'agent-reply':
    case 'agent-stop':
      return 'agent'
    case 'cloud-connect':
    case 'cloud-forget':
    case 'cloud-list':
    case 'cloud-save':
    case 'cloud-read':
    case 'drive-list':
    case 'drive-read':
    case 'drive-save':
      return 'storage'
    default:
      throw Error('This operation is only available in local Leafset.')
  }
}
const ended = 'Device connection ended. Connect again to continue.'
type Link = { port: MessagePort; stop: () => void; signal: AbortSignal }
const devices = new Map<Purpose, Link>()
const listeners = new Set<() => void>()
export function subscribeDevice(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export const paired = (kind: Purpose) => devices.has(kind)
export function disconnectDevice(kind: Purpose) {
  devices.get(kind)?.stop()
}
function changed() {
  for (const fn of listeners) fn()
}

export function pair(kind: Purpose, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (paired(kind)) return resolve()
    if (location.origin !== webOrigin) return reject(Error('Connect from leafset.pages.dev.'))
    const popup = window.open(localOrigin + '/#pair-' + kind, '_blank', 'popup,width=480,height=590')
    if (!popup) return reject(Error('Allow a pop-up for Leafset and try again.'))
    const timeout = window.setTimeout(
      () => cancel('Start the latest local Leafset on port 4173, then try again.'),
      9000,
    )
    const poll = window.setInterval(() => {
      if (popup.closed) cancel('Connection cancelled.')
    }, 500)
    function cleanup() {
      clearTimeout(timeout)
      clearInterval(poll)
      window.removeEventListener('message', receive)
      signal.removeEventListener('abort', abort)
    }
    function cancel(reason: string) {
      cleanup()
      popup?.close()
      reject(Error(reason))
    }
    function abort() {
      cancel('Connection cancelled.')
    }
    function receive(e: MessageEvent) {
      if (e.origin !== localOrigin || e.source !== popup || e.data?.kind !== kind) return
      if (e.data.type === 'leafset-ready') {
        clearTimeout(timeout)
        popup?.postMessage({ type: 'leafset-request', kind }, localOrigin)
        return
      }
      if (e.data.type !== 'leafset-approved' || !e.ports[0]) return
      cleanup()
      disconnectDevice(kind)
      const port = e.ports[0]
      const life = new AbortController()
      const timer = window.setInterval(() => {
        if (popup?.closed) stop()
      }, 750)
      function stop() {
        if (life.signal.aborted) return
        clearInterval(timer)
        window.removeEventListener('pagehide', stop)
        devices.delete(kind)
        life.abort()
        port.postMessage('end')
        port.close()
        changed()
      }
      window.addEventListener('pagehide', stop)
      port.onmessage = (e) => {
        if (e.data === 'end') stop()
      }
      devices.set(kind, { port, stop, signal: life.signal })
      changed()
      resolve()
    }
    window.addEventListener('message', receive)
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function deviceRequest(route: string, body: unknown, signal?: AbortSignal) {
  const kind = purposeFor(route, body as Body)
  const link = devices.get(kind)
  if (!link) throw Error(ended)
  signal?.throwIfAborted()
  return new Promise<any>((resolve, reject) => {
    const { port1, port2 } = new MessageChannel()
    function finish() {
      port1.close()
      signal?.removeEventListener('abort', abort)
      link!.signal.removeEventListener('abort', abort)
    }
    function abort() {
      port1.postMessage('cancel')
      finish()
      reject(signal?.reason ?? Error(ended))
    }
    signal?.addEventListener('abort', abort, { once: true })
    link.signal.addEventListener('abort', abort, { once: true })
    port1.onmessage = ({ data }) => {
      finish()
      if (data.error) reject(Error(data.error))
      else resolve(data.result)
    }
    link.port.postMessage({ route, body }, [port2])
  })
}
