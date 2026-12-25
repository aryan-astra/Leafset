import { registerHooks } from 'node:module'
import { randomUUID } from 'node:crypto'
import { modelMetadata } from './modelMetadata.mjs'
import { tokenUsage } from './tokenUsage.mjs'

// The SDK persists a separate opaque host ID per installation. appId only names its local store.
export const planConfig = {
  appName: 'Leafset',
  appId: 'leafset.local',
  redirectPort: 0,
  sendHostId: true,
}

// A popup approves one active profile. Invalidate its requests when the SDK starts
// changing accounts, including requests between model discovery and inference.
export function planApprovals(client) {
  let active
  client.subscribe((state) => {
    const profile = state.status === 'connected' && state.sharing && state.profileId
    if (profile && active?.profile === profile) return
    active?.life.abort()
    active = profile ? { profile, id: randomUUID(), life: new AbortController() } : undefined
  })
  return {
    current: (state) => (active && active.profile === state.profileId ? active.id : undefined),
    signal: (id) => (active && active.id === id ? active.life.signal : undefined),
  }
}

// The pinned local DevKit (0a36fef) drops model limits, reasoning and the
// completion's usage. Restore those fields only during its import.
// Keep authentication, refresh, cancellation, errors and transport in the SDK.
// No changes to the installed files, global fetch or the user's credentials.
export async function loadChatGPT() {
  const entry = new URL('../.cache/siwc/packages/local/dist/index.js', import.meta.url)
  const models = new URL('models.js', entry).href
  const responses = new URL('responses.js', entry).href
  const hooks = registerHooks({
    load(url, context, nextLoad) {
      const result = nextLoad(url, context)
      if (url !== models && url !== responses) return result
      let source = String(result.source)
      const extend = (anchor, extra) => {
        if (source.split(anchor).length !== 2)
          throw Error('Unexpected ChatGPT DevKit build. Run the pinned Leafset setup again.')
        source = source.replace(anchor, anchor + extra)
      }
      if (url === models) {
        extend(
          'displayName: model.display_name',
          ', supported_reasoning_levels: model.supported_reasoning_levels, default_reasoning_level: model.default_reasoning_level, context_window: model.context_window, max_context_window: model.max_context_window',
        )
      } else {
        extend(
          'model: options.model',
          ', ...(options.effort ? {reasoning: {effort: options.effort}} : {})',
        )
        extend('completed = true;', ' options.onUsage?.(event.response?.usage);')
      }
      return { ...result, source }
    },
  })
  try {
    return await import(entry.href)
  } finally {
    hooks.deregister()
  }
}

export async function planModels(client, signal) {
  const models = await client.listModels({ signal })
  return models.map((model) => ({
    slug: model.slug,
    displayName: model.displayName,
    ...modelMetadata('ChatGPT', model),
  }))
}

export async function planResponse(client, { model, effort }, prompt, signal) {
  const models = await planModels(client, signal)
  if (!models.length) return { error: 'No models were offered for this ChatGPT plan.' }
  const selected = models.find((m) => m.slug === model)
  if (!selected) return { error: 'The selected model is unavailable. Refresh models in Settings.' }
  if (effort !== undefined && !selected.reasoningEfforts?.includes(effort))
    return { error: 'This model no longer offers that reasoning effort. Refresh models in Settings.' }
  let response
  let counters = {}
  try {
    response = await client.streamResponse({
      model,
      effort,
      signal,
      ...prompt,
      onUsage: (usage) => {
        counters = tokenUsage('ChatGPT', { usage }, selected)
      },
    })
  } catch (error) {
    if (error.code === 'subscription_sharing_usage_limit_exceeded')
      return {
        error:
          'ChatGPT sign-in succeeded, but plan access is off or a limit was reached. Open Plan usage in Settings, select Connected App Limits, check Leafset and save your settings. If your allowance is exhausted, wait for the reset.',
      }
    throw error
  }
  const { text } = response
  if (!text?.trim())
    return { error: 'ChatGPT finished without returning text. Your source is unchanged.' }
  return { text, model: selected.displayName, ...counters }
}
