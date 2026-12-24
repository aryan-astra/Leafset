import { registerHooks } from 'node:module'
import { modelMetadata } from './modelMetadata.mjs'

// The pinned local DevKit (0a36fef) projects away model capabilities and
// doesn't forward reasoning. Adapt those two fields only during its import.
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
      const source = String(result.source)
      const anchor = url === models ? 'displayName: model.display_name' : 'model: options.model'
      const extra =
        url === models
          ? 'supported_reasoning_levels: model.supported_reasoning_levels, default_reasoning_level: model.default_reasoning_level'
          : '...(options.effort ? {reasoning: {effort: options.effort}} : {})'
      if (source.split(anchor).length !== 2)
        throw Error('Unexpected ChatGPT DevKit build. Run the pinned Leafset setup again.')
      return { ...result, source: source.replace(anchor, anchor + ', ' + extra) }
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
  try {
    response = await client.streamResponse({ model, effort, signal, ...prompt })
  } catch (error) {
    if (error.code === 'subscription_sharing_usage_limit_exceeded')
      return {
        error:
          'ChatGPT sign-in succeeded, but plan access is off or a limit was reached. Open Manage usage → Connected App Limits, check Leafset and save your settings. If your allowance is exhausted, wait for the reset.',
      }
    throw error
  }
  const { text } = response
  if (!text?.trim())
    return { error: 'ChatGPT finished without returning text. Your source is unchanged.' }
  return { text, model: selected.displayName }
}
