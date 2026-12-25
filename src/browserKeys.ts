import {
  catalog,
  check,
  cloudProviders,
  complete,
  failure,
  rejectedCredential,
  type Discovery,
} from '../scripts/providers.mjs'
import { photoPrompt, reviewPrompt } from '../scripts/prompts.mjs'
import type { Link } from './routing.ts'

// Only opaque handles enter React state. Even after expiry a handle must never
// fall through to another destination, including a newly paired computer.
const prefix = 'browser:'
export function browserKey(id: unknown): id is string {
  return typeof id === 'string' && id.startsWith(prefix)
}
export const browserProvider = (name: string) => Object.hasOwn(cloudProviders, name)
type Session = {
  provider: string
  key: string
  browser: true
  awaitingFirstUse: boolean
  expires: number
  discovery: Discovery
  life: AbortController
}
const sessions = new Map<string, Session>()
export const needsFirstUse = (id: string) => sessions.get(id)?.awaitingFirstUse === true
const hour = 3600000
let page = new AbortController()
function forget(id: string) {
  sessions.get(id)?.life.abort()
  sessions.delete(id)
}
export function clearBrowserKeys() {
  page.abort()
  page = new AbortController()
  for (const id of sessions.keys()) forget(id)
}
export function browserStatus(credential: string): Link | undefined {
  const link = sessions.get(credential)
  if (!link) return
  if (link.expires <= Date.now()) {
    forget(credential)
    return
  }
  const { provider, discovery, expires } = link
  return { credential, provider, expires, model: '', ...discovery }
}
async function discover(account: Pick<Session, 'provider' | 'key' | 'browser'>, signal: AbortSignal) {
  // Sarvam's public catalog permits browser reads. Its authenticated Document AI
  // check doesn't, so only send the key on a user-requested model call.
  const result = await catalog(account, signal, account.provider !== 'Sarvam')
  signal.throwIfAborted()
  check(!JSON.stringify(result).includes(account.key), 'The model catalog contained a credential.')
  return result
}
export async function addBrowserKey(provider: string, key: string, cancel: AbortSignal) {
  const signal = AbortSignal.any([page.signal, cancel])
  try {
    check(
      typeof provider === 'string' && browserProvider(provider),
      'Choose a supported cloud provider.',
    )
    const account = { provider, key, browser: true } as const
    const discovery = await discover(account, signal)
    signal.throwIfAborted()
    for (const [id, old] of sessions) if (old.provider === provider) forget(id)
    const id = prefix + crypto.randomUUID()
    sessions.set(id, {
      ...account,
      discovery,
      awaitingFirstUse: provider === 'Sarvam',
      expires: Date.now() + hour,
      life: new AbortController(),
    })
    return browserStatus(id)!
  } catch (error) {
    signal.throwIfAborted()
    throw Error(failure(error).error)
  }
}

export async function browserRequest(
  route: string,
  data: Record<string, unknown>,
  cancel?: AbortSignal,
) {
  const { credential, model, effort } = data
  if (typeof credential !== 'string') throw Error('Choose an AI connection.')
  if (route === 'forget') {
    forget(credential)
    return {}
  }
  if (!browserStatus(credential)) throw Error('Connection ended. Reconnect in Settings.')
  const link = sessions.get(credential)!
  const signal = cancel ? AbortSignal.any([cancel, link.life.signal]) : link.life.signal
  try {
    signal.throwIfAborted()
    if (route === 'check-key') {
      link.discovery = await discover(link, signal)
      link.expires = Date.now() + hour
      return browserStatus(credential)!
    }
    check(
      data.confirm === true &&
        typeof model === 'string' &&
        (effort === undefined || typeof effort === 'string'),
      'Choose a model and review this request before sending.',
    )
    let instructions: string, input: string, jpeg: string | undefined
    if (route === 'transcribe') {
      const question = data.question ?? ''
      check(
        ['OpenAI', 'Claude', 'Gemini', 'Sarvam'].includes(link.provider) &&
          link.discovery.modelMetadata?.[model]?.imageInput !== false,
        'Choose an image-capable model.',
      )
      check(typeof question === 'string' && question.length <= 1200, 'Shorten the image question.')
      check(
        typeof data.jpeg === 'string' &&
          data.jpeg.length <= 2800000 &&
          /^\/9j\/[A-Za-z0-9+/]+=*$/.test(data.jpeg),
        'Choose a smaller JPEG image.',
      )
      jpeg = data.jpeg
      const bytes = atob(jpeg)
      check(
        bytes.length > 16 && bytes.endsWith('\xff\xd9') && btoa(bytes) === jpeg,
        'Invalid image data.',
      )
      ;[instructions, input] = photoPrompt(question)
    } else {
      check(route === 'ask' || route === 'edit', 'This tool requires local Leafset.')
      check(
        typeof data.request === 'string' && data.request.trim() && typeof data.target === 'string',
        'Review the request before sending.',
      )
      ;({ instructions, input } = reviewPrompt(route === 'ask', data))
    }
    link.expires = Date.now() + hour
    const result = await complete(
      link,
      model,
      instructions,
      input,
      signal,
      effort,
      route === 'ask' && data.workspace === true,
      jpeg,
    )
    signal.throwIfAborted()
    check(!result.text.includes(link.key), 'The response contained a credential.')
    link.awaitingFirstUse = false
    return result
  } catch (error) {
    signal.throwIfAborted()
    if (rejectedCredential(error)) forget(credential)
    throw Error(failure(error).error)
  }
}
