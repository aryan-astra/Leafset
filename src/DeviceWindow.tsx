import { useEffect, useState } from 'react'
import { api } from './changes'
import { notifyPlanChange, planChannel, purposes, type Purpose, purposeFor, webOrigin } from './device'
import { Brand } from './brand/Brand'
import { Check, LoaderCircle } from 'lucide-react'

const permissions = {
  plan: 'Let this Leafset tab show your ChatGPT name and email when available, list your models and use your plan for questions and edits. Requests can use credits. Check your usage settings before continuing.',
  models:
    'Let this Leafset tab connect your API keys and local model servers, list models and submit requests. Your providers may charge for usage.',
  storage:
    'Let this Leafset tab connect your selected storage, list backups, save project ZIPs and restore them. Scheduled backups can run while connected.',
  agent:
    'Let this Leafset tab create an MCP connection. A client with its token can read the project and propose changes.',
}

// Accept only handles issued through this specific port. A second tab cannot adopt a local session.
function serve(kind: Purpose, port: MessagePort, done: () => void, approval?: string) {
  const owned = new Map<string, string>()
  const updates =
    kind === 'plan' && typeof BroadcastChannel === 'function' ? new BroadcastChannel(planChannel) : null
  if (updates) updates.onmessage = stop
  const life = new AbortController()
  function stop() {
    if (life.signal.aborted) return
    life.abort()
    updates?.close()
    window.removeEventListener('pagehide', stop)
    clearInterval(timer)
    port.postMessage('end')
    port.close()
    for (const [id, route] of owned) {
      const field = route === 'agent-stop' ? 'handle' : route === 'stop-auth' ? 'ticket' : 'credential'
      void api(route, { [field]: id }).catch(() => {})
    }
    done()
  }
  const timer = window.setInterval(() => {
    if (!window.opener || window.opener.closed) stop()
  }, 1000)
  window.addEventListener('pagehide', stop)
  port.onmessage = async (e) => {
    if (e.data === 'end') return stop()
    const reply = e.ports[0]
    if (!reply) return
    const job = new AbortController()
    reply.onmessage = () => job.abort()
    const signal = AbortSignal.any([life.signal, job.signal])
    try {
      const { route, body } = e.data
      if (!body || typeof body !== 'object' || Array.isArray(body) || purposeFor(route, body) !== kind)
        throw Error('This connection does not allow that action.')
      const owns = (id: unknown) => typeof id === 'string' && owned.has(id)
      if (
        (body.credential !== undefined && !owns(body.credential)) ||
        (body.handle !== undefined && !owns(body.handle)) ||
        (body.ticket !== undefined && !owns(body.ticket)) ||
        (route === 'restore-links' &&
          (!Array.isArray(body.credentials) || !body.credentials.every(owns)))
      )
        throw Error('Reconnect on this device.')
      // The approved account stays in this popup. The hosted tab cannot change it.
      const request = kind === 'plan' ? { ...body, pairing: false, planApproval: approval } : body
      const result = await api(route, request, signal)
      if (result.stalePlan) return stop()
      if (result.handle) owned.set(result.handle, 'agent-stop')
      if (result.ticket) owned.set(result.ticket, 'stop-auth')
      if (result.credential)
        owned.set(result.credential, route === 'cloud-connect' ? 'cloud-forget' : 'forget')
      if (route === 'forget' || route === 'cloud-forget') owned.delete(body.credential)
      if (route === 'agent-stop') owned.delete(body.handle)
      if (route === 'stop-auth' || (route === 'auth-result' && !result.waiting))
        owned.delete(body.ticket)
      reply.postMessage({ result })
    } catch (error) {
      reply.postMessage({ error: (error as Error).message })
    } finally {
      reply.close()
    }
  }
  return stop
}

type PlanPreview = {
  status: string
  sharing: boolean
  approval?: string
  identity?: { name?: string; email?: string }
  profileLabel?: string
}

export function DeviceWindow({ kind }: { kind: Purpose }) {
  const [ready, setReady] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [stop, setStop] = useState<() => void>()
  const [ended, finish] = useState(false)
  const [plan, preview] = useState<PlanPreview>()
  useEffect(() => {
    function request(e: MessageEvent) {
      if (
        e.source === window.opener &&
        e.origin === webOrigin &&
        e.data?.type === 'leafset-request' &&
        e.data.kind === kind
      )
        setReady(true)
    }
    window.addEventListener('message', request)
    window.opener?.postMessage({ type: 'leafset-ready', kind }, webOrigin)
    return () => window.removeEventListener('message', request)
  }, [kind])
  useEffect(() => {
    if (!ready || kind !== 'plan') return
    const controller = new AbortController()
    void api('session', { pairing: true }, controller.signal)
      .then(preview)
      .catch((e) => {
        if (!controller.signal.aborted) warn(e.message)
      })
    return () => controller.abort()
  }, [ready, kind])
  async function allow(newProfile = false) {
    if (!ready || busy || ended || stop) return
    warn('')
    wait(true)
    try {
      if (kind === 'plan') {
        if (newProfile || !plan?.approval) {
          const auth = await api('signin', {
            pairing: true,
            newProfile,
            reconsent: !newProfile && plan?.status === 'connected',
          })
          notifyPlanChange()
          preview(auth)
          if (!auth.sharing || !auth.approval)
            throw Error('Plan access is off. Check your ChatGPT connection and try again.')
          return // Show the signed-in account before granting this tab access.
        }
        const check = await api('session', { planApproval: plan.approval })
        if (check.stalePlan || !check.sharing) {
          preview(await api('session', { pairing: true }))
          throw Error('The active account changed. Review it before connecting.')
        }
      }
      if (!window.opener || window.opener.closed) throw Error('Reopen this connection from Leafset.')
      const { port1, port2 } = new MessageChannel()
      window.opener.postMessage({ type: 'leafset-approved', kind }, webOrigin, [port2])
      const close = serve(kind, port1, () => finish(true), plan?.approval)
      setStop(() => close)
      window.opener.focus()
    } catch (e) {
      if (kind === 'plan' && !stop && newProfile)
        preview(await api('session', { pairing: true }).catch(() => undefined))
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <main className="deviceWindow">
      <div className="connectStack">
        <Brand />
        <h1>{purposes[kind]}</h1>
        {ended ? (
          <p role="status">Disconnected. You can close this window.</p>
        ) : stop ? (
          <>
            <strong className="row">
              <Check />
              Connected to leafset.pages.dev
            </strong>
            <p>Return to your workspace. Keep this window open while you work.</p>
            <button className="outline" onClick={stop}>
              Disconnect
            </button>
          </>
        ) : ready ? (
          <>
            <p>{permissions[kind]}</p>
            {kind === 'plan' && (
              <p>
                In{' '}
                <a target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
                  ChatGPT usage settings
                </a>
                , turn on Leafset under Connected App Limits and save. Choose 100% for full plan access.
                Leave extra credits off to avoid paid usage.
              </p>
            )}
            <small>
              Approve only if you opened this window from leafset.pages.dev. Closing it ends access for
              that tab.
            </small>
            {plan?.status === 'connected' && (
              <p role="status">
                Signed in as{' '}
                <strong>{plan.identity?.email || plan.identity?.name || plan.profileLabel}</strong>
              </p>
            )}
            <button
              className="primary"
              disabled={busy || (kind === 'plan' && !plan && !error)}
              onClick={() => allow()}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" />
                  Finish signing in
                </>
              ) : kind === 'plan' && !plan?.approval ? (
                'Continue with ChatGPT'
              ) : (
                'Allow connection'
              )}
            </button>
            {plan?.profileLabel && (
              <button className="outline" disabled={busy} onClick={() => allow(true)}>
                Use another ChatGPT account
              </button>
            )}
            <button
              onClick={() => {
                if (busy) void api('cancel').catch(() => {})
                window.close()
              }}
            >
              Cancel
            </button>
          </>
        ) : (
          <p>Open this window from leafset.pages.dev to connect.</p>
        )}
        {error && <small role="alert">{error}</small>}
      </div>
    </main>
  )
}
