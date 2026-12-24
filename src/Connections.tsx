import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowUpRight, Check, KeyRound, LogOut } from 'lucide-react'
import { api } from './changes'
import { demo } from './mode'
import { connectionLabel, isLocalProvider, providers, type Link, type Rules } from './routing'
import './connections.css'

const storageKey = 'leafsetLinks'
const linkChange = 'leafset:connection-changed'
export function refreshConnectionStatus() {
  window.dispatchEvent(new Event(linkChange))
}

export function useConnections() {
  const [links, update] = useState<Link[]>(() => {
    if (demo) return []
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
      return saved
        .filter((l: Link) => providers.includes(l.provider) && /^[\da-f-]{36}$/i.test(l.credential))
        .map(({ provider, credential, model, expires }: Link) => ({
          provider,
          credential,
          model,
          expires,
          models: [],
          state: 'restoring',
        }))
    } catch {
      return []
    }
  })
  useEffect(() => {
    if (demo) return
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify(
          links.map(({ provider, credential, model, expires }) => ({
            provider,
            credential,
            model,
            expires,
          })),
        ),
      )
    } catch {
      // Connections still work with storage blocked.
    }
  }, [links])
  const handles = links.map((link) => link.credential).join(',')
  useEffect(() => {
    if (demo || !handles) return
    const credentials = handles.split(',')
    let active: AbortController | undefined
    async function restore() {
      active?.abort()
      const controller = new AbortController()
      active = controller
      const signal = controller.signal
      try {
        const result = await api('restore-links', { credentials }, signal)
        const live = new Map<string, Link>(result.links.map((link: Link) => [link.credential, link]))
        if (!signal.aborted)
          update((items) =>
            items.map((link) => {
              if (!credentials.includes(link.credential)) return link
              const restored = live.get(link.credential)
              return restored?.provider === link.provider
                ? restored.expires >= link.expires
                  ? { ...link, ...restored, state: undefined }
                  : link
                : { ...link, state: 'reconnect' }
            }),
          )
      } catch {
        if (!signal.aborted)
          update((items) =>
            items.map((link) =>
              credentials.includes(link.credential) && link.state !== 'reconnect'
                ? { ...link, state: 'unavailable' }
                : link,
            ),
          )
      }
    }
    void restore()
    const interval = window.setInterval(restore, 15000)
    window.addEventListener('focus', restore)
    window.addEventListener(linkChange, restore)
    return () => {
      active?.abort()
      window.clearInterval(interval)
      window.removeEventListener('focus', restore)
      window.removeEventListener(linkChange, restore)
    }
  }, [handles])
  return [links, update] as const
}

export function LinkStatus({ links }: { links: Link[] }) {
  if (!links.length) return null
  const online = links.filter((link) => connectionLabel(link) === 'Connected').length
  const label =
    online === links.length ? online + ' connected' : online + '/' + links.length + ' connected'
  return (
    <small className={'statusBadge' + (online ? ' online' : '')} aria-hidden="true">
      {label}
    </small>
  )
}

export function Authorize({
  provider,
  done,
}: {
  provider: 'OpenRouter' | 'Drive'
  done: (link: Link) => void
}) {
  const [url, setURL] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const id = useRef<HTMLInputElement>(null),
    secret = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const google = provider === 'Drive'
  async function begin() {
    const controller = new AbortController()
    active.current = controller
    const signal = controller.signal
    wait(true)
    warn('')
    const clientSecret = secret.current?.value.trim()
    if (secret.current) secret.current.value = ''
    let ticket = ''
    try {
      const flow = await api(
        'start-auth',
        { provider, clientId: id.current?.value.trim(), clientSecret },
        signal,
      )
      ticket = flow.ticket
      setURL(flow.url)
      while (!signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 1300))
        const result = await api('auth-result', { ticket }, signal)
        if (!result.waiting) {
          ticket = ''
          done(result)
          return
        }
      }
    } catch (e) {
      if (!signal.aborted) warn((e as Error).message)
    } finally {
      if (ticket) void api('stop-auth', { ticket }).catch(() => {})
      setURL('')
      wait(false)
    }
  }
  if (demo)
    return (
      <small>Account connections are available on the local server. This preview stays offline.</small>
    )
  return (
    <div className="connectStack">
      {google && !busy && (
        <>
          <small>
            Use a Desktop app OAuth client from your{' '}
            <a href="https://console.cloud.google.com/auth/clients" rel="noreferrer" target="_blank">
              Google Cloud project <ArrowUpRight />
            </a>{' '}
            with Drive API enabled. Leafset lists only ZIPs accessible to this app.
          </small>
          <label>
            Client ID
            <input ref={id} autoComplete="off" placeholder="…apps.googleusercontent.com" />
          </label>
          <label>
            Client secret
            <input ref={secret} autoComplete="off" type="password" placeholder="If issued by Google" />
          </label>
        </>
      )}
      {url ? (
        <div className="row">
          <a href={url} target="_blank" rel="noreferrer">
            Authorize {google ? 'Google Drive' : provider} <ArrowUpRight />
          </a>
          <span className="fill" />
          <button onClick={() => active.current?.abort()}>Cancel</button>
        </div>
      ) : (
        <button className="outline" disabled={busy} onClick={begin}>
          {busy ? 'Connecting…' : 'Connect ' + (google ? 'Google Drive' : provider)}
          <ArrowUpRight />
        </button>
      )}
      {url && (
        <small role="status">
          Finish authorization in the new tab within five minutes. Keep this dialog open.
        </small>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
export function Connections({
  links,
  update,
  rules,
  save,
  proceed,
  initial,
}: {
  links: Link[]
  update: Dispatch<SetStateAction<Link[]>>
  rules: Rules
  save: (next: Rules) => void
  proceed?: () => void
  initial?: string
}) {
  function assigned(provider: string) {
    const chat = rules.Chat === 'Key:' + provider,
      edit = rules.Edit === 'Key:' + provider
    return chat === edit ? 'both' : chat ? 'Chat' : 'Edit'
  }
  const [provider, choose] = useState(initial || links[0]?.provider || 'OpenAI')
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [notice, notify] = useState(''),
    [task, assign] = useState(() => assigned(provider))
  const key = useRef<HTMLInputElement>(null)
  const current = links.find((l) => l.provider === provider)
  const [editedModel, select] = useState<string | null>(null)
  const model = editedModel ?? current?.model ?? ''
  const local = isLocalProvider(provider)
  const status = current && connectionLabel(current)
  function add(link: Link) {
    update((links) => [
      ...links.filter((item) => item.provider !== link.provider),
      { ...link, model: current?.model ?? '' },
    ])
    select(null)
  }
  async function connect() {
    const value = key.current?.value.trim()
    if (key.current) key.current.value = ''
    wait(true)
    warn('')
    notify('')
    try {
      add(
        demo
          ? {
              provider,
              model: '',
              credential: 'preview-' + provider,
              expires: Date.now() + 3600000,
              models: ['preview-text'],
            }
          : await api('add-key', { provider, key: value }),
      )
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function checkConnection(link: Link) {
    wait(true)
    warn('')
    notify('')
    try {
      const next = await api('check-key', { credential: link.credential })
      update((links) =>
        links.map((item) =>
          item.credential === link.credential ? { ...item, ...next, state: undefined } : item,
        ),
      )
      notify('Connection checked. Models refreshed.')
    } catch (e) {
      warn((e as Error).message)
      refreshConnectionStatus()
    } finally {
      wait(false)
    }
  }
  async function disconnect(link: Link) {
    wait(true)
    warn('')
    notify('')
    try {
      if (!demo && connectionLabel(link) !== 'Reconnect')
        await api('forget', { credential: link.credential })
      update((links) => links.filter((item) => item.credential !== link.credential))
      select(null)
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="connectStack">
      <p>
        {demo
          ? 'Preview connections use sample replies. Keys stay disabled here.'
          : 'Connect your API account or a local model server. Keys stay in server memory and expire after an hour of inactivity.'}
      </p>
      <label>
        Provider
        <select
          disabled={busy}
          value={provider}
          onChange={(e) => {
            const p = e.target.value
            choose(p)
            assign(assigned(p))
            warn('')
            notify('')
            select(null)
          }}
        >
          {providers.map((p) => {
            const link = links.find((l) => l.provider === p)
            return (
              <option key={p} value={p}>
                {p === 'Compatible' ? 'Custom · OpenAI compatible' : p}
                {link ? ' · ' + connectionLabel(link) : ''}
              </option>
            )
          })}
        </select>
      </label>
      {current && (
        <div className="row">
          <small className="fill" role="status">
            {status === 'Reconnect' ? 'Connection ended. Reconnect to use ' + provider + '.' : status}
          </small>
          <button disabled={busy} onClick={() => void disconnect(current)}>
            <LogOut />
            {status === 'Reconnect' ? 'Remove connection' : 'Disconnect'}
          </button>
        </div>
      )}
      {current && status !== 'Reconnect' ? (
        <>
          {!demo && status !== 'Checking…' && (
            <button className="outline" disabled={busy} onClick={() => void checkConnection(current)}>
              {busy ? 'Checking…' : 'Check connection and refresh models'}
            </button>
          )}
          {current.models.length > 0 && (
            <label>
              Available models
              <select
                value={current.models.includes(model) ? model : ''}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">Choose a text model</option>
                {current.models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          )}
          {local ? (
            !current.models.length && (
              <small>Install a text model in {provider} and refresh models.</small>
            )
          ) : (
            <label>
              Model ID
              <input
                value={model}
                placeholder="Enter a text model ID"
                onChange={(e) => select(e.target.value.trim())}
                spellCheck={false}
              />
            </label>
          )}
          <label>
            Use for
            <select value={task} onChange={(e) => assign(e.target.value)}>
              <option value="both">Questions and source edits</option>
              <option value="Chat">Questions</option>
              <option value="Edit">Source edits</option>
              <option value="none">Keep current routing</option>
            </select>
          </label>
          <button
            className="primary"
            disabled={
              busy ||
              status !== 'Connected' ||
              !/^[\w][\w.:/@+-]{0,199}$/.test(model) ||
              (local && !current.models.includes(model))
            }
            onClick={() => {
              const next = { ...rules }
              for (const t of ['Chat', 'Edit'] as const)
                if (task === 'both' || task === t) next[t] = `Key:${provider}`
              update((links) =>
                links.map((l) => (l.credential === current.credential ? { ...l, model } : l)),
              )
              save(next)
              proceed?.()
            }}
          >
            <Check />
            Use model
          </button>
        </>
      ) : (
        <>
          {provider === 'Ollama' && (
            <small>
              Start Ollama and install a text model. Disable Ollama cloud features for local-only
              processing.
            </small>
          )}
          {provider === 'LM Studio' && (
            <small>
              Start the server on port 1234 in LM Studio’s Developer tab and install a text model.
            </small>
          )}
          {provider === 'Claude' && (
            <small>Use an Anthropic API key. Claude subscription access is separate.</small>
          )}
          {provider === 'Compatible' && (
            <small>
              Set LEAFSET_COMPATIBLE_URL to your provider’s trusted HTTPS API base on the local server.
              It must support /models and /chat/completions.
            </small>
          )}
          {!demo && provider !== 'Ollama' && (
            <label>
              {local ? 'API token (if required by your server)' : 'API key'}
              <input
                key={provider}
                ref={key}
                disabled={busy}
                type="password"
                autoComplete="off"
                placeholder="Paste your key"
                maxLength={4096}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void connect()
                }}
              />
            </label>
          )}
          <button className="primary" disabled={busy} onClick={connect}>
            <KeyRound />
            {demo
              ? 'Preview connection'
              : busy
                ? 'Checking…'
                : local
                  ? 'Connect ' + provider
                  : 'Add key'}
          </button>
          {provider === 'OpenRouter' && !demo && (
            <>
              <small>
                Or authorize a new key with OpenRouter. Manage its spending limit and revoke the key on
                OpenRouter.
              </small>
              <Authorize provider="OpenRouter" done={add} />
            </>
          )}
        </>
      )}
      {notice && <small role="status">{notice}</small>}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
