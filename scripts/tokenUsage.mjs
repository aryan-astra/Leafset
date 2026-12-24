// Never pass through an upstream usage object. Only return numeric counters.
const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : undefined)
const limit = (n) => count(n) || undefined
const sum = (a, b) => (a === undefined || b === undefined ? undefined : count(a + b))

export function tokenLimits(model) {
  const contextWindow =
    limit(model.context_window) ??
    limit(model.context_length) ??
    limit(model.max_context_length) ??
    limit(model.max_context_window)
  const inputLimit = limit(model.inputTokenLimit) ?? limit(model.max_input_tokens)
  return {
    ...(contextWindow && { contextWindow }),
    ...(inputLimit && { inputLimit }),
  }
}

export function tokenUsage(provider, response, model = {}) {
  const usage = provider === 'Gemini' ? response?.usageMetadata : response?.usage
  if (!usage || typeof usage !== 'object') return {}
  let input = count(usage.input_tokens ?? usage.prompt_tokens)
  let output = count(usage.output_tokens ?? usage.completion_tokens)
  let total = count(usage.total_tokens)
  let cached = count(
    (usage.input_tokens_details ?? usage.prompt_tokens_details)?.cached_tokens ??
      usage.prompt_cache_hit_tokens,
  )
  let reasoning = count(
    (usage.output_tokens_details ?? usage.completion_tokens_details)?.reasoning_tokens,
  )
  let cacheWrite
  if (provider === 'Claude') {
    // Anthropic reports fresh input separately from cache reads and writes.
    cached = count(usage.cache_read_input_tokens)
    cacheWrite = count(usage.cache_creation_input_tokens)
    input = sum(sum(input, cached ?? 0), cacheWrite ?? 0)
  } else if (provider === 'Gemini') {
    input = count(usage.promptTokenCount)
    reasoning = count(usage.thoughtsTokenCount)
    output = sum(count(usage.candidatesTokenCount), reasoning ?? 0)
    total = count(usage.totalTokenCount)
    cached = count(usage.cachedContentTokenCount)
  }
  total ??= sum(input, output)
  const fields = { input, output, total, cached, cacheWrite, reasoning }
  const reported = Object.entries(fields).filter(([, n]) => n !== undefined)
  if (!reported.length) return {}
  return {
    usage: {
      ...Object.fromEntries(reported),
      ...(limit(model.contextWindow) && { contextWindow: model.contextWindow }),
      ...(limit(model.inputLimit) && { inputLimit: model.inputLimit }),
    },
  }
}
