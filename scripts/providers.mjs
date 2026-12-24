const bases = {
  OpenAI: 'https://api.openai.com/v1',
  Claude: 'https://api.anthropic.com/v1',
  Gemini: 'https://generativelanguage.googleapis.com/v1beta',
  OpenRouter: 'https://openrouter.ai/api/v1',
  Groq: 'https://api.groq.com/openai/v1',
  Mistral: 'https://api.mistral.ai/v1',
  DeepSeek: 'https://api.deepseek.com',
  Grok: 'https://api.x.ai/v1',
  Perplexity: 'https://api.perplexity.ai',
}
// A custom base is a local operator choice, never supplied by imported projects or web requests.
const custom = process.env.LEAFSET_COMPATIBLE_URL
if (custom && /^https:\/\//.test(custom)) bases.Compatible = custom.replace(/\/+$/, '')
class ProviderError extends Error {}
export function failure(error) {
  return {
    error:
      error instanceof ProviderError
        ? error.message
        : 'Connection failed. Check your provider, key, model and network.',
  }
}
export function check(condition, message) {
  if (!condition) throw new ProviderError(message)
}
export async function remote(url, init, signal, binary = false) {
  const response = await fetch(url, {
    ...init,
    redirect: 'error',
    signal: AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])]),
  })
  check(
    response.ok,
    response.status === 429
      ? 'Provider limit reached. Check your usage before retrying.'
      : 'Provider declined the request (' + response.status + '). Check access, credentials and model.',
  )
  const limit = (binary ? 48 : 4) * 1024 * 1024
  const parts = []
  let total = 0
  for await (const chunk of response.body) {
    total += chunk.length
    check(total <= limit, 'Response exceeds the size limit.')
    parts.push(chunk)
  }
  const bytes = Buffer.concat(parts)
  return binary ? bytes : JSON.parse(bytes.toString())
}

function headers({ provider, key }) {
  if (provider === 'Claude') return { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
  if (provider === 'Gemini') return { 'x-goog-api-key': key }
  return { Authorization: 'Bearer ' + key }
}
export function validModel(id) {
  return typeof id === 'string' && /^[\w][\w.:/@+-]{0,199}$/.test(id)
}
export async function catalog(link, signal) {
  const { provider, key } = link
  check(
    Object.hasOwn(bases, provider),
    'Unsupported provider. For a custom API set LEAFSET_COMPATIBLE_URL to its trusted HTTPS base and restart Leafset.',
  )
  check(typeof key === 'string' && /^[!-~]{5,4096}$/.test(key), 'Enter a valid API key.')
  if (provider === 'Perplexity') return []
  const result = await remote(bases[provider] + '/models', { headers: headers(link) }, signal)
  const models =
    provider === 'Gemini'
      ? result.models
          ?.filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
          .map((m) => m.name.replace(/^models\//, ''))
      : result.data?.map((m) => m.id)
  return (models ?? []).filter(validModel).sort()
}
export async function complete(link, model, system, input, signal) {
  check(validModel(model), 'Choose a model in AI connections.')
  const { provider } = link
  const user = { role: 'user', content: input }
  let path = '/chat/completions',
    body = { model, messages: [{ role: 'system', content: system }, user] }
  let extract = (r) => r.choices?.[0]?.message?.content
  if (provider === 'Claude') {
    path = '/messages'
    body = { model, system, messages: [user], max_tokens: 4096 }
    extract = (r) =>
      r.content
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('')
  } else if (provider === 'Gemini') {
    path = '/models/' + encodeURIComponent(model) + ':generateContent'
    body = {
      system_instruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: input }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }
    extract = (r) =>
      r.candidates?.[0]?.content.parts
        .filter((c) => !c.thought)
        .map((c) => c.text)
        .join('')
  } else if (provider === 'OpenAI') {
    path = '/responses'
    body = { model, instructions: system, input, store: false }
    extract = (r) =>
      r.output
        .filter((m) => m.type === 'message')
        .flatMap((m) => m.content)
        .map((c) => c.text)
        .join('')
  }
  const result = await remote(
    bases[provider] + path,
    {
      method: 'POST',
      headers: { ...headers(link), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    signal,
  )
  const text = extract(result)
  check(
    typeof text === 'string' && text.length > 0,
    'No text returned. Choose a text model and try again.',
  )
  return { text, model }
}
