import { tokenLimits } from './tokenUsage.mjs'

const isEffort = (value) => typeof value === 'string' && /^[a-z][a-z0-9_-]{0,31}$/.test(value)

function reasoning(values, preferred, supported) {
  const levels = Array.isArray(values) ? [...new Set(values.filter(isEffort))] : []
  return {
    ...((levels.length > 0 || typeof supported === 'boolean') && {
      reasoningSupported: levels.length > 0 || supported,
    }),
    ...(levels.length > 0 && { reasoningEfforts: levels }),
    ...(isEffort(preferred) && { defaultReasoningEffort: preferred }),
  }
}

function ollamaLevel(value) {
  return value === true ? 'on' : value === false ? 'off' : value
}

export function modelMetadata(provider, model) {
  const name = provider === 'Gemini' ? model.displayName : (model.display_name ?? model.name)
  const displayName = typeof name === 'string' ? name.trim().slice(0, 200) : ''
  const details = { ...tokenLimits(model), ...(displayName && { displayName }) }
  if (provider === 'Sarvam') {
    const { efforts, default_effort } = model.reasoning ?? {}
    return {
      ...details,
      ...reasoning(efforts, default_effort),
      imageInput: model.supports_image_input === true,
    }
  }
  if (provider === 'ChatGPT' || provider === 'OpenAI' || provider === 'Compatible') {
    const levels = model.supported_reasoning_levels
    const values = Array.isArray(levels)
      ? levels.map((level) => level?.effort ?? level)
      : (model.supported_reasoning_efforts ?? model.reasoning_efforts)
    return {
      ...details,
      ...reasoning(values, model.default_reasoning_level ?? model.default_reasoning_effort),
    }
  }
  if (provider === 'OpenRouter') {
    const config = model.reasoning
    const supported = config?.supported_efforts
    const values =
      config?.mandatory === true && Array.isArray(supported)
        ? supported.filter((value) => value !== 'none')
        : supported
    const preferred = config?.default_enabled === false ? 'none' : config?.default_effort
    return { ...details, ...reasoning(values, preferred, config ? true : undefined) }
  }
  if (provider === 'Claude') {
    const config = model.capabilities?.effort
    const values =
      config?.supported === true
        ? Object.keys(config).filter((value) => config[value]?.supported === true)
        : []
    return { ...details, ...reasoning(values, undefined, model.capabilities?.thinking?.supported) }
  }
  if (provider === 'Grok') {
    const config = model.capabilities
    return { ...details, ...reasoning(config?.reasoning_effort, config?.default_reasoning_effort) }
  }
  if (provider === 'DeepSeek') {
    return { ...details, ...reasoning(model.effort?.supported_levels, model.effort?.default_level) }
  }
  if (provider === 'Gemini' || provider === 'Mistral') {
    const supported = provider === 'Gemini' ? model.thinking : model.capabilities?.reasoning
    return { ...details, ...reasoning(undefined, undefined, supported) }
  }
  if (provider === 'Ollama' && Array.isArray(model.thinking?.values)) {
    const values = model.thinking.values.map(ollamaLevel)
    const supported = values.some((value) => isEffort(value) && value !== 'off')
    return {
      ...details,
      ...reasoning(supported ? values : [], ollamaLevel(model.thinking.default), supported),
    }
  }
  if (provider === 'LM Studio') {
    const config = model.capabilities?.reasoning
    // The native catalog's binary controls are not reliably honored on chat completions.
    const values = Array.isArray(config?.allowed_options)
      ? config.allowed_options.filter((value) => value !== 'on' && value !== 'off')
      : undefined
    return { ...details, ...reasoning(values, config?.default, config ? true : undefined) }
  }
  return details
}

export function effortParameters(provider, effort) {
  if (effort === undefined) return {}
  if (provider === 'OpenAI') return { reasoning: { effort } }
  if (provider === 'OpenRouter')
    return {
      reasoning: { effort, ...(effort !== 'none' && { enabled: true }) },
      provider: { require_parameters: true },
    }
  if (provider === 'Claude') return { output_config: { effort } }
  if (provider === 'DeepSeek') return { reasoning_effort: effort, thinking: { type: 'enabled' } }
  if (provider === 'Ollama')
    return { reasoning_effort: effort === 'off' ? 'none' : effort === 'on' ? 'high' : effort }
  return { reasoning_effort: effort }
}
