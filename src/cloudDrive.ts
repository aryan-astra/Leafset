import { maxBackup } from './backup.ts'

export const cloudNames = { google: 'Google Drive', dropbox: 'Dropbox' } as const
export type Provider = keyof typeof cloudNames
export type CloudProfile = { provider: Provider; account: string }
type Access = { token: string; expires: number; account: string }
export type RemoteFile = { id: string; name: string; size: number }
export type Drive = {
  list: () => Promise<RemoteFile[]>
  read: (entry: RemoteFile) => Promise<Uint8Array>
  put: (name: string, bytes: Uint8Array) => Promise<void>
}

async function auth(provider: Provider | 'claude', action: string, account = '', signal?: AbortSignal) {
  const profile = provider === 'claude'
  const timeout = AbortSignal.timeout(43000)
  const result = await fetch((profile ? '/api/auth/' : '/api/storage/') + provider + '/' + action, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    headers: {
      'x-leafset': profile ? 'profile' : 'storage',
      [action === 'cancel' ? 'x-leafset-state' : 'x-account']: account,
    },
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  })
  if (!result.headers.get('content-type')?.includes('application/json'))
    throw Error('Could not reach the sign-in service.')
  const body = await result.json()
  if (!result.ok || body.error) throw Error(body.error || 'Sign-in unavailable.')
  return body
}
export async function connectionOptions() {
  const result = await fetch('/api/storage/config', {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (!result.ok) throw Error('Storage sign-in is unreachable.')
  const { providers, claude } = await result.json()
  if (!Array.isArray(providers)) throw Error('Invalid storage configuration.')
  return {
    providers: (Object.keys(cloudNames) as Provider[]).filter((id) => providers.includes(id)),
    claude: claude === true,
  }
}
export async function availableProviders() {
  return (await connectionOptions()).providers
}

let access: Access | undefined
async function renew(provider: Provider, account = '', signal?: AbortSignal) {
  const value: Access = await auth(provider, 'access', account, signal)
  signal?.throwIfAborted()
  if (!/^[\w-]{43}$/.test(value.account) || !value.token || (account && value.account !== account))
    throw Error('Reconnect the same storage account.')
  access = value
  return value
}
export function disconnectCloud(provider: Provider) {
  access = undefined
  return auth(provider, 'disconnect')
}
function claudeNotice(issue: unknown) {
  switch (issue) {
    case 'permission':
      return 'Claude did not grant access. Check the account and invitation, or use your own API key.'
    case 'expired':
      return 'The Claude sign-in code expired. Start again in one tab.'
    case 'registration':
    case 'exchange':
      return (
        'Claude could not complete authorization. Report this in Settings → Feedback (' + issue + ').'
      )
    case 'discovery':
    case 'unreachable':
      return 'Leafset could not reach Claude. Try again later (' + issue + ').'
    case 'issuer':
    case 'signature':
    case 'identity':
      return 'Leafset could not verify the Claude profile. Try again or report this (' + issue + ').'
    case 'session':
      return 'Leafset could not save the Claude profile. Please report this in Settings → Feedback.'
    default:
      return 'Claude sign-in did not finish. Allow site cookies and try again in a single tab.'
  }
}

async function consent(provider: Provider | 'claude', expected: string, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (typeof BroadcastChannel !== 'function')
    throw Error('Sign-in needs a browser that supports communication between tabs.')
  const popup = window.open('', '_blank', 'popup,width=540,height=720')
  if (!popup) throw Error('Allow the sign-in window and try again.')
  popup.opener = null
  const channel = new BroadcastChannel('leafset-authorize')
  let timeout, onAbort
  try {
    const { url, state } = await auth(provider, 'start', expected, signal)
    signal?.throwIfAborted()
    await new Promise<void>((resolve, reject) => {
      onAbort = () => {
        // A provider can detach the popup, preventing close() from stopping a late callback.
        if (provider === 'claude') void auth('claude', 'cancel', state).catch(() => {})
        reject(signal?.reason)
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      const cancel = (issue?: unknown) =>
        reject(
          Error(
            provider === 'claude'
              ? claudeNotice(issue)
              : expected
                ? 'Reconnect with the account that owns this library.'
                : 'Sign-in did not finish. Try again.',
          ),
        )
      channel.onmessage = ({ data }) => {
        if (data?.state === state) {
          if (data.ok) resolve()
          else cancel(data.issue)
        }
      }
      // Account choosers can sever the opener with COOP and report a closed
      // window even while a user is granting access. Trust the callback,
      // explicit cancellation or expiry of the server's state cookie.
      timeout = window.setTimeout(cancel, 600000)
      popup.location.replace(url)
    })
  } finally {
    if (onAbort) signal?.removeEventListener('abort', onAbort)
    clearTimeout(timeout)
    channel.close()
    popup.close()
  }
}

export async function connectCloud(
  provider: Provider,
  expected = '',
  signal?: AbortSignal,
): Promise<CloudProfile> {
  await consent(provider, expected, signal)
  const { account } = await renew(provider, expected, signal)
  signal?.throwIfAborted()
  return { provider, account }
}

export type ClaudeIdentity = {
  avatarSeed: number
  identity: { name?: string; email?: string }
  remainingMs: number
}
export async function claudeSession(signal?: AbortSignal): Promise<ClaudeIdentity | undefined> {
  const result = await auth('claude', 'session', '', signal)
  return result.identity && Number.isInteger(result.avatarSeed) && result.remainingMs > 0
    ? result
    : undefined
}
export async function signInClaude(signal: AbortSignal) {
  await consent('claude', '', signal)
  const profile = await claudeSession(signal)
  signal.throwIfAborted()
  if (!profile) throw Error('Could not open the Claude profile. Allow site cookies and try again.')
  return profile
}
export const signOutClaude = () => auth('claude', 'disconnect')

const google = 'https://www.googleapis.com/drive/v3/files'
const dropbox = 'https://api.dropboxapi.com/2/files/list_folder'
const content = 'https://content.dropboxapi.com/2/files/'
const json = { 'Content-Type': 'application/json' }
const argument = (name: string, opts = {}) => ({
  'Dropbox-API-Arg': JSON.stringify({ path: '/' + name, ...opts }).replace(
    /[^\x20-\x7e]/g,
    (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'),
  ),
})
const allowed = (name: string) =>
  /^(?:Leafset-[\p{L}\p{N} _-]{1,180}\.zip|ls2-[\da-z-]{1,180}\.(?:zip|json))$/u.test(name)
function check(response: Response) {
  if (response.status === 429) throw Error('Storage is busy. Leafset will retry later.')
  if (response.status === 401 || response.status === 403)
    throw Error('Storage access denied. Reconnect in Storage.')
  if (!response.ok) throw Error('Storage request failed (' + response.status + ').')
  return response
}
async function readLimited(response: Response, limit: number) {
  const reader = check(response).body?.getReader()
  if (!reader || Number(response.headers.get('content-length')) > limit)
    throw Error('Storage response exceeds the limit.')
  const blocks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      await reader.cancel()
      throw Error('Storage response exceeds the limit.')
    }
    blocks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const block of blocks) {
    bytes.set(block, offset)
    offset += block.length
  }
  return bytes
}

export function cloudDrive({ provider, account }: CloudProfile, signal?: AbortSignal): Drive {
  if (!Object.hasOwn(cloudNames, provider)) throw Error('Choose an available storage provider.')
  let folder = '',
    parents: string[] = []
  const abort = () => AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])])
  async function request(url: string, init: RequestInit = {}) {
    for (let attempt = 0; attempt < 2; attempt++) {
      signal?.throwIfAborted()
      if (!access || access.account !== account || access.expires < Date.now() + 60000 || attempt)
        await renew(provider, account, signal)
      if (access?.account !== account) throw Error('Reconnect the same storage account.')
      const response = await fetch(url, {
        ...init,
        headers: { ...init.headers, Authorization: 'Bearer ' + access.token },
        credentials: 'omit',
        signal: abort(),
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      })
      if (response.status !== 401 || attempt) return check(response)
    }
    throw Error('Reconnect in Storage.')
  }
  async function data(url: string, init?: RequestInit) {
    return JSON.parse(
      new TextDecoder().decode(await readLimited(await request(url, init), 4 * 1024 * 1024)),
    )
  }
  const incomplete = 'Storage returned an incomplete file list. Try syncing again.'
  type Item = { id: string; shared?: boolean; name?: string; size?: string | number; '.tag'?: string }
  async function pages(load: (page: string) => Promise<{ items: Item[]; next?: string }>) {
    const seen = new Set<string>()
    const all: Item[] = []
    let page = ''
    for (;;) {
      if (seen.size >= 200) throw Error('Too many files. Archive older backups to another folder.')
      seen.add(page)
      const { items, next } = await load(page)
      if (!Array.isArray(items)) throw Error(incomplete)
      for (const item of items) all.push(item)
      if (next === undefined) return all
      if (typeof next !== 'string' || seen.has(next)) throw Error(incomplete)
      page = next
    }
  }
  function googleItems(q: string, folders = false) {
    return pages(async (page) => {
      const params = new URLSearchParams({
        q,
        fields: 'nextPageToken,incompleteSearch,files(' + (folders ? 'id,shared' : 'id,name,size') + ')',
        pageSize: '1000',
      })
      if (folders) params.set('orderBy', 'createdTime')
      if (page) params.set('pageToken', page)
      const result = await data(google + '?' + params)
      if (result.incompleteSearch) throw Error(incomplete)
      return { items: result.files, next: result.nextPageToken }
    })
  }
  async function googleFolders() {
    const marker = { leafsetLibrary: 'v2' }
    const q =
      "trashed = false and 'me' in owners and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='leafsetLibrary' and value='v2' }"
    let items = await googleItems(q, true)
    if (!items.length) {
      const created = await data(google, {
        method: 'POST',
        headers: json,
        body: JSON.stringify({
          name: 'Leafset',
          mimeType: 'application/vnd.google-apps.folder',
          appProperties: marker,
        }),
      })
      items = await googleItems(q, true)
      if (!items.length) items = [created]
    }
    if (items.some((f) => f.shared)) throw Error('Make the Leafset folder private before syncing.')
    if (items.some((f) => typeof f.id !== 'string' || !/^[\w-]+$/.test(f.id))) throw Error(incomplete)
    parents = items.map((f) => f.id)
    folder = parents[0]
  }
  async function list() {
    let items
    if (provider === 'google') {
      await googleFolders()
      items = await googleItems(
        'trashed = false and (' + parents.map((id) => "'" + id + "' in parents").join(' or ') + ')',
      )
    } else {
      items = await pages(async (page) => {
        const result = await data(dropbox + (page ? '/continue' : ''), {
          method: 'POST',
          headers: json,
          body: JSON.stringify(page ? { cursor: page } : { path: '', limit: 1000 }),
        })
        if (typeof result.has_more !== 'boolean' || (result.has_more && !result.cursor))
          throw Error(incomplete)
        return { items: result.entries, next: result.has_more ? result.cursor : undefined }
      })
    }
    const files: RemoteFile[] = []
    for (const f of items) {
      if (provider === 'dropbox' && f['.tag'] !== 'file') continue
      if (typeof f.name !== 'string') throw Error(incomplete)
      if (!allowed(f.name)) continue
      const size = Number(f.size)
      if (typeof f.id !== 'string' || !f.id || !Number.isSafeInteger(size) || size < 0)
        throw Error(incomplete)
      files.push({ id: f.id, name: f.name, size })
    }
    return files
  }
  async function read({ id, name, size }: RemoteFile) {
    const limit = name.endsWith('.json') ? 65536 : maxBackup
    if (!allowed(name) || size > limit) throw Error('Unsupported cloud file.')
    const response =
      provider === 'google'
        ? await request(google + '/' + encodeURIComponent(id) + '?alt=media')
        : await request(content + 'download', { method: 'POST', headers: argument(name) })
    return readLimited(response, limit)
  }
  async function put(name: string, bytes: Uint8Array) {
    if (!allowed(name) || bytes.length > maxBackup) throw Error('Choose a Leafset backup under 48 MB.')
    const type = name.endsWith('.zip') ? 'application/zip' : 'application/json'
    const body = new Blob([Uint8Array.from(bytes)], { type })
    if (provider === 'google') {
      if (!folder) await googleFolders()
      const boundary = crypto.randomUUID()
      const start =
        '--' +
        boundary +
        '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify({ name, parents: [folder] }) +
        '\r\n--' +
        boundary +
        '\r\nContent-Type: ' +
        type +
        '\r\n\r\n'
      await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: new Blob([start, body, '\r\n--' + boundary + '--\r\n']),
      })
    } else {
      await request(content + 'upload', {
        method: 'POST',
        headers: {
          ...argument(name, { mode: 'add', mute: true, autorename: false }),
          'Content-Type': 'application/octet-stream',
        },
        body,
      })
    }
  }
  return { list, read, put }
}
