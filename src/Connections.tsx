import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, KeyRound, LogOut } from 'lucide-react'
import { api } from './changes'
import { demo } from './mode'
import { providers, type Link, type Rules } from './routing'
import './connections.css'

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
  update: (links: Link[]) => void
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
    [task, assign] = useState(() => assigned(provider))
  const key = useRef<HTMLInputElement>(null)
  const current = links.find((l) => l.provider === provider)
  const [model, select] = useState(current?.model || '')
  function add(link: Link) {
    update([...links, { ...link, model: '' }])
    select('')
  }
  async function connect() {
    const value = key.current?.value.trim()
    if (key.current) key.current.value = ''
    wait(true)
    warn('')
    try {
      add(
        demo
          ? {
              provider,
              model: '',
              credential: 'preview',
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
  return (
    <div className="connectStack">
      <p>
        {demo
          ? 'Preview connections use sample replies. Keys stay disabled here.'
          : 'Use your own API account. Keys stay in local server memory for up to an hour. Each approved request can incur charges.'}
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
            select(links.find((l) => l.provider === p)?.model || '')
          }}
        >
          {providers.map((p) => (
            <option key={p} value={p}>
              {p === 'Compatible' ? 'Custom · OpenAI compatible' : p}
              {links.some((l) => l.provider === p) ? ' · added' : ''}
            </option>
          ))}
        </select>
      </label>
      {current ? (
        <>
          <div className="row">
            <small className="fill">
              Session ends by{' '}
              {new Date(current.expires).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </small>
            <button
              disabled={busy}
              onClick={async () => {
                wait(true)
                try {
                  if (!demo) await api('forget', { credential: current.credential })
                  update(links.filter((l) => l !== current))
                  select('')
                  warn('')
                } catch (e) {
                  warn((e as Error).message)
                } finally {
                  wait(false)
                }
              }}
            >
              <LogOut />
              Disconnect
            </button>
          </div>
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
          <label>
            Model ID
            <input
              value={model}
              placeholder="Enter a text model ID"
              onChange={(e) => select(e.target.value.trim())}
              spellCheck={false}
            />
          </label>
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
            disabled={busy || !/^([\w][\w.:/@+-]{0,199})$/.test(model)}
            onClick={() => {
              const next = { ...rules }
              for (const t of ['Chat', 'Edit'] as const)
                if (task === 'both' || task === t) next[t] = `Key:${provider}`
              update(links.map((l) => (l === current ? { ...l, model } : l)))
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
          {provider === 'Claude' && (
            <small>Use an Anthropic API key. Claude subscription access is separate.</small>
          )}
          {provider === 'Compatible' && (
            <small>
              Set LEAFSET_COMPATIBLE_URL to your provider’s trusted HTTPS API base on the local server.
              It must support /models and /chat/completions.
            </small>
          )}
          {!demo && (
            <label>
              API key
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
            {demo ? 'Preview connection' : busy ? 'Checking…' : 'Add key'}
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
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
