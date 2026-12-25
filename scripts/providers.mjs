import { effortParameters, modelMetadata } from './modelMetadata.mjs'
import { tokenUsage } from './tokenUsage.mjs'
import { workspaceTool } from './workspace.mjs'

export const cloudProviders = Object.freeze({
  OpenAI: 'https://api.openai.com/v1',
  Claude: 'https://api.anthropic.com/v1',
  Gemini: 'https://generativelanguage.googleapis.com/v1beta',
  Sarvam: 'https://api.sarvam.ai/v2',
  OpenRouter: 'https://openrouter.ai/api/v1',
  Groq: 'https://api.groq.com/openai/v1',
  Mistral: 'https://api.mistral.ai/v1',
  DeepSeek: 'https://api.deepseek.com',
  Grok: 'https://api.grok.com/v1',
  Perplexity: 'https://api.perplexity.ai',
})
const bases = {
  ...cloudProviders,
  Ollama: 'http://127.0.0.1:11434/v1',
  'LM Studio': 'http://127.0.0.1:1234/v1',
}
// A custom base is a local operator choice, never supplied by imported projects or web requests.
const custom = typeof window === 'undefined' && process.env.LEAFSET_COMPATIBLE_URL
if (custom && /^https:\/\//.test(custom)) bases.Compatible = custom.replace(/\/+$/, '')
const reviewFormat = {
  type: 'json_schema',
  json_schema: {
    name: 'leafset_review',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        note: { type: 'string' },
        edits: {
          type: 'array',
          items: {
            type: 'object',
            properties: { before: { type: 'string' }, after: { type: 'string' } },
            required: ['before', 'after'],
            additionalProperties: false,
          },
        },
      },
      required: ['note', 'edits'],
      additionalProperties: false,
    },
  },
}
const workspaceFormat = {
  type: 'json_schema',
  json_schema: {
    name: 'leafset_workspace',
    schema: {
      ...reviewFormat.json_schema.schema,
      properties: {
        ...reviewFormat.json_schema.schema.properties,
        action: workspaceTool.inputSchema,
      },
    },
  },
}
export function isLocal(provider) {
  return provider === 'Ollama' || provider === 'LM Studio'
}
class ProviderError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}
export function rejectedCredential(error) {
  return error instanceof ProviderError && error.status === 401
}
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
export async function remote(url, init, signal, binary = false, timeout = 90000) {
  const response = await fetch(url, {
    ...init,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]),
  })
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    const status = response.status
    const message = {
      400: 'Request rejected (400). Check the API key, model and request format.',
      401: 'Authentication failed (401). Check your API key and reconnect.',
      402: 'Insufficient credits (402). Check billing before retrying.',
      403: 'Access denied (403). Check this key’s permissions and account access.',
      404: 'Model or endpoint unavailable (404). Check the server and selected model.',
      429: 'Provider limit reached (429). Check your rate limits and credits before retrying.',
    }[status]
    throw new ProviderError(
      message ??
        (status >= 500 ? 'Provider temporarily unavailable' : 'Request declined') + ' (' + status + ').',
      status,
    )
  }
  const limit = (binary ? 48 : 4) * 1024 * 1024
  const parts = []
  let total = 0
  for await (const chunk of response.body) {
    total += chunk.length
    check(total <= limit, 'Response exceeds the size limit.')
    parts.push(chunk)
  }
  if (binary) return Buffer.concat(parts)
  return JSON.parse(await new Blob(parts).text())
}

function headers({ provider, key, browser }) {
  if (provider === 'Sarvam') return key ? { 'api-subscription-key': key } : {}
  if (provider === 'Claude')
    return {
      'x-api-key': key,
      'anthropic-version': '2026-10-21',
      ...(browser && { 'anthropic-dangerous-direct-browser-access': 'true' }),
    }
  if (provider === 'Gemini') return { 'x-goog-api-key': key }
  return key ? { Authorization: 'Bearer ' + key } : {}
}
export function validModel(id) {
  return typeof id === 'string' && /^[\w][\w.:/@+-]{0,199}$/.test(id)
}
async function request(link, path, signal, body, base = bases[link.provider]) {
  if (link.browser)
    check(
      Object.hasOwn(cloudProviders, link.provider) &&
        new URL(base + path).origin === new URL(cloudProviders[link.provider]).origin,
      'Choose a supported cloud provider.',
    )
  let requestHeaders = headers(link)
  if (body) requestHeaders = { ...requestHeaders, 'Content-Type': 'application/json' }
  try {
    return await remote(
      base + path,
      { method: body ? 'POST' : 'GET', headers: requestHeaders, body: body && JSON.stringify(body) },
      signal,
      false,
      body ? (isLocal(link.provider) ? 180000 : 90000) : 12000,
    )
  } catch (error) {
    if (error instanceof ProviderError || signal?.aborted) throw error
    if (error.name === 'TimeoutError')
      throw new ProviderError(link.provider + ' timed out. Try again when the server is ready.')
    if (error instanceof SyntaxError)
      throw new ProviderError(link.provider + ' returned an unreadable response.')
    if (link.browser)
      throw new ProviderError(
        'Could not reach ' +
          link.provider +
          '. Check your network. If the provider blocks browser requests (CORS), connect through local Leafset.',
      )
    throw new ProviderError(
      isLocal(link.provider)
        ? 'Could not reach ' +
            link.provider +
            '. Start its local API server at ' +
            bases[link.provider] +
            '.'
        : 'Could not reach ' + link.provider + '. Check your network and retry.',
    )
  }
}

async function enrichLocalCatalog(link, models, signal) {
  const { provider } = link
  const base = new URL(bases[provider]).origin
  const timeout = AbortSignal.timeout(5000)
  const metadataSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
  const metadataRequest = (path, body) =>
    request(link, path, metadataSignal, body, base).catch(() => null)
  if (provider === 'Ollama') {
    const ids = [...models.keys()]
    for (let start = 0; start < ids.length && !metadataSignal.aborted; start += 4) {
      await Promise.all(
        ids.slice(start, start + 4).map(async (id) => {
          const details = await metadataRequest('/api/show', { model: id })
          if (details) models.set(id, { ...models.get(id), ...modelMetadata(provider, details) })
        }),
      )
    }
  } else {
    const result = await metadataRequest('/api/v1/models')
    for (const model of Array.isArray(result?.models) ? result.models : []) {
      if (model?.type !== 'llm') continue
      const instances = Array.isArray(model.loaded_instances) ? model.loaded_instances : []
      const variants = Array.isArray(model.variants) ? model.variants : []
      const details = modelMetadata(provider, model)
      for (const id of [model.key, ...variants, ...instances.map((item) => item?.id)])
        if (models.has(id)) models.set(id, { ...models.get(id), ...details })
    }
  }
  signal?.throwIfAborted()
}

export async function catalog(link, signal, verify = true) {
  const { provider, key } = link
  check(
    Object.hasOwn(bases, provider),
    'Unsupported provider. For a custom API set LEAFSET_COMPATIBLE_URL to its trusted HTTPS base and restart Leafset.',
  )
  check(
    (isLocal(provider) && !key) || (typeof key === 'string' && /^[!-~]{5,4096}$/.test(key)),
    'Enter a valid API key.',
  )
  if (provider === 'OpenRouter') {
    const result = await request(link, '/key', signal)
    check(result?.data && typeof result.data.label === 'string', 'OpenRouter did not verify the key.')
  }
  // The Token Factory catalog is public. Verify against a read-only authenticated
  // endpoint without running a paid completion or uploading a sample document.
  if (provider === 'Sarvam' && verify) {
    const info = await request(
      link,
      '/doc-ai/v1/capabilities',
      signal,
      undefined,
      new URL(bases.Sarvam).origin,
    )
    check(Array.isArray(info?.operations), 'Sarvam could not verify this workspace key.')
  }
  const path =
    provider === 'Perplexity' ? '/v1/models' : provider === 'Grok' ? '/language-models' : '/models'
  const models = new Map()
  const native = new Set()
  const seen = new Set()
  let query = ''
  for (let page = 0; page < 10; page++) {
    const result = await request(
      provider === 'Sarvam' ? { provider, browser: link.browser } : link,
      path + query,
      signal,
    )
    const list = provider === 'Gemini' || provider === 'Grok' ? result?.models : result?.data
    check(Array.isArray(list), provider + ' returned an invalid model catalog.')
    for (const m of list) {
      if (!m || m.active === false || m.capabilities?.completion_chat === false) continue
      if (
        provider === 'Sarvam' &&
        (m.type !== 'chat' ||
          m.access !== 'standard' ||
          !Array.isArray(m.endpoints) ||
          !m.endpoints.includes('/v2/chat/completions') ||
          ['removed', 'retired', 'deprecated'].includes(m.status))
      )
        continue
      if (
        provider === 'OpenRouter' &&
        Array.isArray(m.endpoints) &&
        !m.endpoints.includes('/api/v1/chat/completions')
      )
        continue
      const inputs = m.architecture?.input_modalities ?? m.input_modalities
      const outputs = m.architecture?.output_modalities ?? m.output_modalities
      if (Array.isArray(inputs) && !inputs.includes('text')) continue
      if (Array.isArray(outputs) && !outputs.includes('text')) continue
      if (provider === 'Sarvam' && m.author === 'sarvam') native.add(m.id)
      const id =
        provider === 'Gemini'
          ? Array.isArray(m.supportedGenerationMethods) &&
            m.supportedGenerationMethods.includes('generateContent') &&
            typeof m.name === 'string' &&
            m.name.replace(/^models\//, '')
          : m.id
      if (validModel(id) && (provider !== 'Ollama' || !/[:-]cloud(?:$|:)/i.test(id)))
        models.set(id, {
          ...modelMetadata(provider, m),
          ...(Array.isArray(inputs) && { imageInput: inputs.includes('image') }),
        })
    }
    const cursor =
      provider === 'Gemini'
        ? result.nextPageToken
        : provider === 'Claude' && result.has_more && result.last_id
    if (typeof cursor !== 'string' || !cursor || seen.has(cursor)) break
    seen.add(cursor)
    query = '?' + new URLSearchParams({ [provider === 'Gemini' ? 'pageToken' : 'after_id']: cursor })
  }
  if (isLocal(provider) && models.size > 0) await enrichLocalCatalog(link, models, signal)
  const ids = [...models.keys()].sort()
  if (native.size) ids.sort((a, b) => Number(native.has(b)) - Number(native.has(a)))
  return { models: ids, modelMetadata: Object.fromEntries(models) }
}
export async function complete(link, model, system, input, signal, effort, workspace = false, jpeg) {
  check(validModel(model), 'Choose a model in AI connections.')
  const { provider } = link
  const metadata = link.discovery.modelMetadata
  const details = Object.hasOwn(metadata, model) ? metadata[model] : undefined
  check(
    effort === undefined || details?.reasoningEfforts?.includes(effort),
    'This reasoning effort is unavailable for the selected model. Refresh models or use the provider default.',
  )
  const user = { role: 'user', content: input }
  // Bare Sonar IDs use the legacy chat endpoint. Agent IDs use Responses.
  const sonar = provider === 'Perplexity' && /^sonar(?:-[\w-]+)?$/.test(model)
  let path = '/chat/completions',
    body = { model, messages: [{ role: 'system', content: system }, user] }
  let extract = (r) => {
    const content = r?.choices?.[0]?.message?.content
    return Array.isArray(content)
      ? content
          .filter((c) => c.type === 'text')
          .map((c) => c.text)
          .join('')
      : content
  }
  if (provider === 'Sarvam') {
    check(link.discovery.models.includes(model), 'Choose a listed Sarvam chat model.')
    body.max_tokens = 8192
    if (jpeg) {
      check(details?.imageInput, 'Choose a Sarvam model with image input.')
      user.content = [
        { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + jpeg } },
        { type: 'text', text: input },
      ]
    } else body.response_format = { type: 'json_object' }
  } else if (isLocal(provider)) {
    body.response_format = workspace ? workspaceFormat : reviewFormat
  } else if (provider === 'Claude') {
    path = '/messages'
    if (jpeg)
      user.content = [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpeg } },
        { type: 'text', text: input },
      ]
    body = { model, system, messages: [user], max_tokens: 4096 }
    extract = (r) =>
      r?.content
        ?.filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('')
  } else if (provider === 'Gemini') {
    path = '/models/' + encodeURIComponent(model) + ':generateContent'
    const parts = [{ text: input }]
    if (jpeg) parts.unshift({ inlineData: { mimeType: 'image/jpeg', data: jpeg } })
    body = {
      system_instruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      ...(!jpeg && { generationConfig: { responseMimeType: 'application/json' } }),
    }
    extract = (r) =>
      r?.candidates?.[0]?.content?.parts
        ?.filter((c) => !c.thought)
        .map((c) => c.text)
        .join('')
  } else if (provider === 'OpenAI' || (provider === 'Perplexity' && !sonar)) {
    path = provider === 'OpenAI' ? '/responses' : '/v1/responses'
    body = { model, instructions: system, input, store: false }
    if (jpeg)
      body.input = [
        {
          role: 'user',
          content: [
            { type: 'input_text', text: input },
            { type: 'input_image', image_url: 'data:image/jpeg;base64,' + jpeg },
          ],
        },
      ]
    extract = (r) =>
      r?.output
        ?.filter((m) => m.type === 'message')
        .flatMap((m) => m.content ?? [])
        .filter((c) => c.type === 'output_text')
        .map((c) => c.text)
        .join('')
  }
  const result = await request(link, path, signal, { ...body, ...effortParameters(provider, effort) })
  const output = extract(result)
  const text =
    typeof output === 'string' ? output.replace(/^\s*<think>[\s\S]*?<\/think>\s*/, '').trim() : output
  check(
    typeof text === 'string' && text.length > 0,
    'No text returned. Choose a text model and try again.',
  )
  return { text, model, ...tokenUsage(provider, result, details) }
}
