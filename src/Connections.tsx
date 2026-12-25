import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowUpRight, Check, KeyRound, LogOut } from 'lucide-react'
import { api } from './changes'
import {
  addBrowserKey,
  browserKey,
  browserProvider,
  browserStatus,
  clearBrowserKeys,
  needsFirstUse,
} from './browserKeys'
import { demo } from './mode'
import { DeviceLink, useDevice } from './DeviceLink'
import { hosted } from './hosted'
import {
  connectionLabel,
  isLocalProvider,
  linkModelName,
  modelIDPattern,
  providers,
  refreshCatalog,
  selectLinkModel,
  supportedEffort,
  type Link,
  type Rules,
} from './routing'
import { EffortPicker } from './ModelPicker'
import './connections.css'

const storageKey = 'leafsetLinks'
const linkChange = 'leafset:connection-changed'
export function refreshConnectionStatus() {
  window.dispatchEvent(new Event(linkChange))
}

export function useConnections() {
  const paired = useDevice('models')
  const [links, update] = useState<Link[]>(() => {
    if (hosted || demo) return []
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
      return saved
        .filter((l: Link) => providers.includes(l.provider) && /^[\da-f-]{36}$/i.test(l.credential))
        .map(({ provider, credential, model, manualModel, effort, expires }: Link) => ({
          provider,
          credential,
          model: typeof model === 'string' ? model : '',
          manualModel: manualModel ?? Boolean(model),
          effort,
          expires,
          models: [],
          state: 'restoring',
        }))
    } catch {
      return []
    }
  })
  useEffect(() => {
    if (hosted || demo) return
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify(
          links.map(({ provider, credential, model, manualModel, effort, expires }) => ({
            provider,
            credential,
            model,
            manualModel,
            effort,
            expires,
          })),
        ),
      )
    } catch {
      // Connections still work with storage blocked.
    }
  }, [links])
  useEffect(() => {
    if (hosted && !paired) update((items) => items.filter((l) => browserKey(l.credential)))
  }, [paired])
  const directHandles = links
    .filter((l) => browserKey(l.credential))
    .map((l) => l.credential)
    .join(',')
  useEffect(() => {
    if (!hosted) return
    window.addEventListener('pagehide', clearBrowserKeys)
    return () => window.removeEventListener('pagehide', clearBrowserKeys)
  }, [])
  useEffect(() => {
    if (!directHandles) return
    function sync() {
      const expiry = new Map(directHandles.split(',').map((id) => [id, browserStatus(id)?.expires]))
      update((items) =>
        items.map((link) => {
          if (!expiry.has(link.credential)) return link
          const expires = expiry.get(link.credential)
          return expires ? { ...link, expires } : { ...link, state: 'reconnect' }
        }),
      )
    }
    const interval = window.setInterval(sync, 15000)
    window.addEventListener('pageshow', sync)
    window.addEventListener('focus', sync)
    window.addEventListener(linkChange, sync)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('focus', sync)
      window.removeEventListener(linkChange, sync)
    }
  }, [directHandles])
  const handles = links
    .filter((l) => !browserKey(l.credential))
    .map((l) => l.credential)
    .join(',')
  useEffect(() => {
    if ((hosted && !paired) || demo || !handles) return
    const credentials = handles.split(',')
    let active: AbortController | undefined
    async function restore(event?: Event) {
      active?.abort()
      const controller = new AbortController()
      active = controller
      const signal = controller.signal
      try {
        const refreshProvider = event instanceof CustomEvent ? event.detail : undefined
        const result = await api('restore-links', { credentials, refreshProvider }, signal)
        const live = new Map<string, Link>(result.links.map((link: Link) => [link.credential, link]))
        if (!signal.aborted)
          update((items) =>
            items.map((link) => {
              if (!credentials.includes(link.credential)) return link
              const restored = live.get(link.credential)
              return restored?.provider === link.provider
                ? restored.expires >= link.expires
                  ? selectLinkModel(
                      { ...restored, state: undefined },
                      link.model,
                      link.effort,
                      link.manualModel,
                    )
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
    window.addEventListener('leafset:refresh-catalog', restore)
    return () => {
      active?.abort()
      window.clearInterval(interval)
      window.removeEventListener('focus', restore)
      window.removeEventListener(linkChange, restore)
      window.removeEventListener('leafset:refresh-catalog', restore)
    }
  }, [handles, paired])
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
    // Open synchronously while the click still has user activation. Keep the
    // link below as a fallback for browsers that block new windows.
    const popup = google ? null : window.open('', '_blank', 'popup,width=540,height=720')
    if (popup) popup.opener = null
    try {
      const flow = await api(
        'start-auth',
        { provider, clientId: id.current?.value.trim(), clientSecret },
        signal,
      )
      ticket = flow.ticket
      signal.throwIfAborted()
      const target = new URL(flow.url)
      if (target.origin !== (google ? 'https://accounts.google.com' : 'https://openrouter.ai'))
        throw Error('Unexpected sign-in destination.')
      if (popup && !popup.closed) popup.location.replace(target.href)
      setURL(flow.url)
      while (!signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 1300))
        const result = await api('auth-result', { ticket, storage: google }, signal)
        if (!result.waiting) {
          ticket = ''
          done(result)
          return
        }
      }
    } catch (e) {
      if (!signal.aborted) warn((e as Error).message)
    } finally {
      popup?.close()
      if (ticket) void api('stop-auth', { ticket, storage: google }).catch(() => {})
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
  tool,
}: {
  links: Link[]
  update: Dispatch<SetStateAction<Link[]>>
  rules: Rules
  save: (next: Rules) => void
  proceed?: (provider: string) => void
  initial?: string
  tool?: boolean
}) {
  const linked = useDevice('models')
  function assigned(provider: string) {
    const chat = rules.Chat === 'Key:' + provider,
      edit = rules.Edit === 'Key:' + provider
    if (tool || (!chat && !edit && provider === 'Sarvam' && (!hosted || linked))) return 'none'
    return chat === edit ? 'both' : chat ? 'Chat' : 'Edit'
  }
  const [provider, choose] = useState(initial || links[0]?.provider || (hosted ? '' : 'OpenAI'))
  const [preferBrowser, setPreferBrowser] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [notice, notify] = useState(''),
    [task, assign] = useState(() => assigned(provider))
  const key = useRef<HTMLInputElement>(null)
  const current = links.find((l) => l.provider === provider)
  const router = links.find((l) => l.provider === 'OpenRouter' && connectionLabel(l) === 'Connected')
  useEffect(() => {
    if (current?.credential) refreshCatalog(provider)
  }, [provider, current?.credential])
  const [editedModel, select] = useState<string | null>(null)
  const [editedEffort, selectEffort] = useState<{ model: string; level?: string } | null>(null)
  const [manual, editManual] = useState<string | null>(null)
  const manualID = manual ?? (current?.manualModel ? current.model : '')
  const model =
    manualID ||
    (editedModel && current?.models.includes(editedModel) ? editedModel : '') ||
    (current && !current.manualModel ? current.model : current?.models[0]) ||
    ''
  const listed = current?.models.includes(model)
  const metadata = listed ? current?.modelMetadata?.[model] : undefined
  const effort = supportedEffort(
    metadata?.reasoningEfforts,
    editedEffort?.model === model
      ? editedEffort.level
      : model === current?.model
        ? current.effort
        : undefined,
  )
  const local = isLocalProvider(provider)
  const status = current && connectionLabel(current)
  const connected = current && status !== 'Reconnect'
  const publicCatalog = current?.provider === 'Sarvam' && browserKey(current.credential)
  const direct =
    hosted &&
    browserProvider(provider) &&
    (connected ? browserKey(current.credential) : !linked || preferBrowser)
  function resetSelection() {
    select(null)
    selectEffort(null)
    editManual(null)
  }
  function add(link: Link) {
    update((links) => {
      const previous = links.find((item) => item.provider === link.provider)
      return [
        ...links.filter((item) => item.provider !== link.provider),
        selectLinkModel(link, previous?.model ?? '', previous?.effort, previous?.manualModel),
      ]
    })
    resetSelection()
  }
  function showRouter(link: Link) {
    if (!router) add(link)
    choose('OpenRouter')
    assign(assigned('OpenRouter'))
    resetSelection()
    warn('')
    const prefix = provider === 'Claude' ? 'anthropic/claude' : 'google/gemini'
    const matching = link.models.filter((id) => id.startsWith(prefix))
    if (matching.length) {
      select(matching.includes(link.model) ? link.model : matching[0])
      editManual('')
    }
    notify(
      matching.length
        ? 'Review the OpenRouter model and choose Use model to start.'
        : 'OpenRouter did not list a ' + provider + ' model. Your routing is unchanged.',
    )
  }
  async function connect() {
    if (busy || pending.current) return
    const value = key.current?.value.trim()
    if (key.current) key.current.value = ''
    wait(true)
    warn('')
    notify('')
    const controller = (pending.current = new AbortController())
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
          : direct
            ? await addBrowserKey(provider, value ?? '', controller.signal)
            : await api('add-key', { provider, key: value }),
      )
    } catch (e) {
      if (!controller.signal.aborted) warn((e as Error).message)
    } finally {
      pending.current = null
      wait(false)
    }
  }
  async function checkConnection(link: Link) {
    wait(true)
    warn('')
    notify('')
    try {
      const next: Link = await api('check-key', { credential: link.credential })
      update((links) =>
        links.map((item) =>
          item.credential === link.credential && next.expires >= item.expires
            ? selectLinkModel(next, item.model, item.effort, item.manualModel)
            : item,
        ),
      )
      notify(publicCatalog ? 'Public models refreshed.' : 'Connection checked. Models refreshed.')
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
      if (!demo && (browserKey(link.credential) || connectionLabel(link) !== 'Reconnect'))
        await api('forget', { credential: link.credential })
      update((links) => links.filter((item) => item.credential !== link.credential))
      resetSelection()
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
          : hosted
            ? 'Use your own account. Send shares your prompt and relevant context with the selected provider. Its API rates apply.'
            : 'Send shares your prompt and relevant context with the selected provider. Its usage rates apply. Keys stay in local server memory and expire after an hour of inactivity.'}
      </p>
      <label>
        Provider
        <select
          aria-label="Provider"
          disabled={busy}
          value={provider}
          onChange={(e) => {
            const p = e.target.value
            choose(p)
            setPreferBrowser(false)
            assign(assigned(p))
            warn('')
            notify('')
            resetSelection()
          }}
        >
          {hosted && (
            <option value="" disabled>
              Choose a provider
            </option>
          )}
          {providers.map((p) => {
            const link = links.find((l) => l.provider === p)
            return (
              <option key={p} value={p}>
                {p === 'Compatible' ? 'Custom · OpenAI compatible' : p}
                {link
                  ? ' · ' + (needsFirstUse(link.credential) ? 'Key added' : connectionLabel(link))
                  : ''}
              </option>
            )
          })}
        </select>
      </label>
      {current && (
        <div className="row">
          <small className="fill" role="status">
            {status === 'Reconnect'
              ? 'Connection ended. Reconnect to use ' + provider + '.'
              : needsFirstUse(current.credential)
                ? 'Key added. Sarvam checks it on your first request.'
                : status}
          </small>
          <button disabled={busy} onClick={() => void disconnect(current)}>
            <LogOut />
            {status === 'Reconnect' ? 'Remove connection' : 'Disconnect'}
          </button>
        </div>
      )}
      {hosted && linked && !connected && browserProvider(provider) && (
        <label>
          Connect through
          <select
            disabled={busy}
            value={direct ? 'browser' : 'local'}
            onChange={(e) => {
              setPreferBrowser(e.target.value === 'browser')
              warn('')
            }}
          >
            <option value="local">Local Leafset</option>
            <option value="browser">This tab</option>
          </select>
        </label>
      )}
      {direct && (
        <small>
          This tab sends your key directly to {provider}. Leafset keeps it in memory until you
          disconnect, reload, leave the page or go idle for an hour. Scripts and extensions with page
          access can read it. Use a limited key on a trusted device.
        </small>
      )}
      {hosted && linked && !direct && provider && (
        <small>Keys stay in local Leafset memory and expire after an hour of inactivity.</small>
      )}
      {!provider || (hosted && !linked && !direct) ? null : connected ? (
        <>
          {!demo && status !== 'Checking…' && (
            <button className="outline" disabled={busy} onClick={() => void checkConnection(current)}>
              {busy
                ? 'Checking…'
                : publicCatalog
                  ? 'Refresh public models'
                  : 'Check connection and refresh models'}
            </button>
          )}
          {current.models.length > 0 && (
            <label>
              Available models
              <select
                aria-label="Available models"
                value={listed ? model : ''}
                disabled={status !== 'Connected'}
                onChange={(e) => {
                  select(e.target.value)
                  selectEffort(null)
                  editManual('')
                }}
              >
                {!listed && (
                  <option value="" disabled>
                    Manual model ID
                  </option>
                )}
                {current.models.map((m) => (
                  <option key={m} value={m}>
                    {linkModelName(current, m)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!local && !demo && provider !== 'Sarvam' && (
            <details open={current.manualModel || undefined}>
              <summary>Use a model ID</summary>
              <label>
                Model ID
                <input
                  value={manualID}
                  disabled={status !== 'Connected'}
                  placeholder="Enter a text model ID"
                  spellCheck={false}
                  maxLength={200}
                  onChange={(e) => {
                    editManual(e.target.value.trim())
                    selectEffort(null)
                  }}
                />
              </label>
            </details>
          )}
          <EffortPicker
            metadata={metadata}
            effort={effort}
            onChange={(level) => selectEffort({ model, level })}
            disabled={status !== 'Connected'}
          />
          {status === 'Connected' && !current.models.length && (
            <small>
              {local
                ? 'Install a text model in ' + provider + ' and refresh models.'
                : 'The provider did not list any text models.'}
            </small>
          )}
          <label>
            Use for
            <select aria-label="Use for" value={task} onChange={(e) => assign(e.target.value)}>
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
              (!listed && (!manualID || !modelIDPattern.test(manualID)))
            }
            onClick={() => {
              const next = { ...rules }
              for (const t of ['Chat', 'Edit'] as const)
                if (task === 'both' || task === t) next[t] = `Key:${provider}`
              update((links) =>
                links.map((l) =>
                  l.credential === current.credential
                    ? selectLinkModel(l, model, effort, Boolean(manualID))
                    : l,
                ),
              )
              save(next)
              proceed?.(provider)
            }}
          >
            <Check />
            {(tool || provider === 'Sarvam') && task === 'none' ? 'Done' : 'Use model'}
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
          {!demo && (provider === 'Claude' || provider === 'Gemini') && (
            <small>
              Create a key in{' '}
              <a
                href={
                  provider === 'Claude'
                    ? 'https://platform.claude.com/settings/keys'
                    : 'https://aistudio.google.com/apikey'
                }
                target="_blank"
                rel="noreferrer"
              >
                {provider === 'Claude' ? 'Claude Console' : 'Google AI Studio'}
              </a>
              . API usage is separate from your {provider} subscription.
            </small>
          )}
          {provider === 'Sarvam' && !demo && (
            <small>
              <a href="https://indus.sarvam.ai/key-management" target="_blank" rel="noreferrer">
                Get a Sarvam key <ArrowUpRight />
              </a>{' '}
              for your workspace.{' '}
              {direct
                ? 'Models are public. Sarvam checks your key when you send a request.'
                : 'Leafset checks access through Document AI without uploading a file.'}{' '}
              Your workspace pays for any requests you send.
            </small>
          )}
          {provider === 'Sarvam' && direct && (
            <small>Speech, translation and document OCR require local Leafset.</small>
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
                key={provider + direct}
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
          {!demo && !direct && (provider === 'Claude' || provider === 'Gemini') && (
            <>
              <small>
                Or choose {provider} models through OpenRouter. OpenRouter handles requests and bills
                your account separately.
              </small>
              {router ? (
                <button className="outline" onClick={() => showRouter(router)}>
                  View OpenRouter models
                </button>
              ) : (
                <Authorize key={provider} provider="OpenRouter" done={showRouter} />
              )}
            </>
          )}
          {provider === 'OpenRouter' && !demo && !direct && (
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
      {hosted && !linked && provider && !connected && !busy && (
        <>
          {direct && (
            <small>Some providers block browser requests. You can also use local Leafset.</small>
          )}
          <DeviceLink kind="models" label={'Connect to use ' + provider} />
        </>
      )}
    </div>
  )
}
