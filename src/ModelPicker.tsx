import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Settings2, ExternalLink } from 'lucide-react'
import { demo } from './mode'
import { apps, refreshCatalog, type App } from './routing'
import { hosted } from './hosted'
import type { Account } from './main'
import type { Project } from './project'
import { connectionLabel, linkModelName, type ModelMetadata, type Route, type Task } from './routing'

function effortLabel(effort: string) {
  const title = effort.replace(/^xhigh$/, 'extra high').replace(/[_-]/g, ' ')
  return title.charAt(0).toUpperCase() + title.slice(1)
}

export function EffortPicker({
  metadata,
  effort,
  onChange,
  disabled,
}: {
  metadata?: ModelMetadata
  effort?: string
  onChange: (effort?: string) => void
  disabled?: boolean
}) {
  if (!metadata?.reasoningEfforts?.length)
    return metadata?.reasoningSupported ? <small>The provider manages reasoning effort.</small> : null
  return (
    <label className="modelEffort">
      Reasoning effort
      <select
        aria-label="Reasoning effort"
        value={effort ?? ''}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value || undefined)}
      >
        <option value="">
          {metadata.defaultReasoningEffort
            ? `Provider default (${effortLabel(metadata.defaultReasoningEffort)})`
            : 'Provider default'}
        </option>
        {metadata.reasoningEfforts.map((level) => (
          <option key={level} value={level}>
            {effortLabel(level)}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ChatGPTModelSelect({ account }: { account: Account }) {
  return (
    <select
      className="fill"
      aria-label="ChatGPT model"
      value={account.model?.slug ?? ''}
      disabled={!account.models.length}
      onChange={(e) => account.select(e.target.value)}
    >
      {!account.model && (
        <option disabled value="">
          {account.loading
            ? 'Loading models…'
            : account.models.length
              ? 'Choose a model'
              : 'Models unavailable'}
        </option>
      )}
      {account.models.map((m) => (
        <option key={m.slug} value={m.slug}>
          {m.displayName}
        </option>
      ))}
    </select>
  )
}

export function ModelPicker({
  account,
  task,
  project,
}: {
  account: Account
  task: Task
  project: Project
}) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const route = account.rules[task]
  const chatgpt = route === 'Connected'
  const keyed = route.startsWith('Key:')
  const link = account.links.find((l) => route === 'Key:' + l.provider)
  const connectedLink = link && connectionLabel(link) === 'Connected' ? link : undefined
  const provider = chatgpt
    ? 'ChatGPT'
    : route === 'Browser'
      ? 'On this device'
      : route.replace(/^Key:/, '')
  const model = chatgpt ? account.model?.displayName : connectedLink && linkModelName(connectedLink)
  const modelID = chatgpt ? account.model?.slug : connectedLink?.model
  const effort = chatgpt ? account.effort : connectedLink?.effort
  const effectiveEffort = effort ?? (chatgpt ? account.model?.defaultReasoningEffort : undefined)
  const caption = model
    ? `${provider} · ${model}${effectiveEffort ? ' · ' + effortLabel(effectiveEffort) : ''}`
    : hosted && !keyed && !chatgpt && route !== 'Browser'
      ? provider + ' · copy prompt'
      : provider
  const signIn = chatgpt && !account.session.sharing
  const available: { route: Route; name: string }[] = account.links
    .filter((l) => l.model && connectionLabel(l) === 'Connected')
    .map((l) => ({ route: `Key:${l.provider}`, name: l.provider }))
  if (account.session.sharing) available.unshift({ route: 'Connected', name: 'ChatGPT · your plan' })
  if (hosted) {
    available.push({ route: 'Browser', name: 'On this device' })
    for (const app of Object.keys(apps) as App[])
      available.push({ route: app, name: app + ' · copy prompt' })
  }
  if (!available.some((option) => option.route === route)) available.unshift({ route, name: provider })

  if (task === 'Illustration')
    return (
      <button className="provider" onClick={account.settings} title="AI routing">
        {hosted ? caption : provider}
      </button>
    )

  function manage() {
    panel.current?.hidePopover()
    if (signIn) account.connect()
    else if (keyed) account.connections(provider, project)
    else account.settings()
  }

  return (
    <>
      <button
        type="button"
        className="provider modelTrigger"
        popoverTarget={id}
        aria-label={'Model and provider · ' + caption}
        title={modelID && modelID !== model ? `${caption} (${modelID})` : caption}
      >
        {model ? (
          <span className="modelCaption">
            <span className="modelProvider">{provider} · </span>
            {model}
            {effectiveEffort && <span className="modelLevel"> · {effortLabel(effectiveEffort)}</span>}
          </span>
        ) : (
          <span>{caption}</span>
        )}
        <ChevronDown aria-hidden="true" />
      </button>
      {createPortal(
        <div
          id={id}
          ref={panel}
          popover="auto"
          onToggle={(e) => {
            if (e.newState === 'open' && connectedLink) refreshCatalog(connectedLink.provider)
          }}
          className="modelPopover"
          aria-label="Model and provider"
          role="group"
        >
          <div className="connectStack modelFields">
            <label>
              Provider
              <select
                aria-label="Provider"
                value={route}
                onChange={(e) => {
                  const next = e.target.value as Route
                  account.setRoute(task, next)
                  if (next.startsWith('Key:')) refreshCatalog(next.slice(4))
                }}
              >
                {available.map((option) => (
                  <option key={option.route} value={option.route}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            {chatgpt && account.session.sharing && (
              <>
                <label>
                  Model
                  <ChatGPTModelSelect account={account} />
                </label>
                <EffortPicker
                  metadata={account.model}
                  effort={effort}
                  onChange={account.selectChatGPTEffort}
                />
                {account.catalogError && <small role="alert">{account.catalogError}</small>}
              </>
            )}
            {connectedLink?.model ? (
              <>
                <label>
                  Model
                  <select
                    aria-label={provider + ' model'}
                    value={connectedLink.model}
                    onChange={(e) => account.selectKeyModel(connectedLink.credential, e.target.value)}
                  >
                    {connectedLink.manualModel && (
                      <option value={connectedLink.model}>{connectedLink.model} · manual ID</option>
                    )}
                    {connectedLink.models.map((id) => (
                      <option key={id} value={id}>
                        {linkModelName(connectedLink, id)}
                      </option>
                    ))}
                  </select>
                </label>
                <EffortPicker
                  metadata={connectedLink.modelMetadata?.[connectedLink.model]}
                  effort={effort}
                  onChange={(next) =>
                    account.selectKeyModel(connectedLink.credential, connectedLink.model, next)
                  }
                />
              </>
            ) : link ? (
              <small role="status">
                {connectedLink ? 'No text models available' : connectionLabel(link)}
              </small>
            ) : null}
            <div className="planActions">
              <button onClick={manage}>
                <Settings2 aria-hidden="true" />
                {signIn ? 'Connect ChatGPT' : keyed ? 'Manage connection' : 'AI settings'}
              </button>
              {chatgpt && account.session.sharing && !demo && (
                <a target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
                  Manage usage <ExternalLink aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
