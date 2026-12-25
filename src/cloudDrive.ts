import { maxBackup } from './backup.ts'

export const cloudNames = { google: 'Google Drive', dropbox: 'Dropbox', onedrive: 'OneDrive' } as const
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
    headers: { 'x-leafset': profile ? 'profile' : 'storage', 'x-account': account },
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
      onAbort = () => reject(signal?.reason)
      signal?.addEventListener('abort', onAbort, { once: true })
      const cancel = () =>
        reject(
          Error(
            expected
              ? 'Reconnect with the account that owns this library.'
              : 'Sign-in did not finish. Try again.',
          ),
        )
      channel.onmessage = ({ data }) => {
        if (data?.state === state) {
          if (data.ok) resolve()
          else cancel()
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

export type ClaudeIdentity = { avatarSeed: number; identity: { name?: string; email?: string } }
export async function claudeSession(signal?: AbortSignal): Promise<ClaudeIdentity | undefined> {
  const result = await auth('claude', 'session', '', signal)
  return result.identity && Number.isInteger(result.avatarSeed) ? result : undefined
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
const graph = 'https://graph.microsoft.com/v1.0/me/drive'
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
  async function googleFolders() {
    const marker = { leafsetLibrary: 'v2' }
    const q =
      "trashed = false and 'me' in owners and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='leafsetLibrary' and value='v2' }"
    const find = async () =>
      (
        await data(
          google + '?' + new URLSearchParams({ q, orderBy: 'createdTime', fields: 'files(id,shared)' }),
        )
      ).files
    let items = await find()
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
      items = await find()
      if (!items.length) items = [created]
    }
    if (items.some((f: { shared: boolean }) => f.shared))
      throw Error('Make the Leafset folder private before syncing.')
    parents = items.map((f: { id: string }) => f.id).filter((id: string) => /^[\w-]+$/.test(id))
    if (!parents.length) throw Error('Unable to open the Leafset folder.')
    folder = parents[0]
  }
  async function root() {
    if (provider === 'google') await googleFolders()
    if (provider === 'onedrive') {
      const item = await data(graph + '/special/approot')
      if (!item.id || !item.folder) throw Error('Unable to open the OneDrive app folder.')
      folder = graph + '/items/' + encodeURIComponent(item.id)
    }
  }
  async function list() {
    await root()
    const files: RemoteFile[] = []
    let page = ''
    let pages = 0
    do {
      if (++pages > 200) throw Error('Too many files. Archive older backups to another folder.')
      let items
      if (provider === 'google') {
        const q =
          'trashed = false and (' + parents.map((id) => "'" + id + "' in parents").join(' or ') + ')'
        const params = new URLSearchParams({
          q,
          fields: 'nextPageToken,files(id,name,size)',
          pageSize: '1000',
        })
        if (page) params.set('pageToken', page)
        const result = await data(google + '?' + params)
        items = result.files
        page = result.nextPageToken
      } else if (provider === 'dropbox') {
        const result = await data(dropbox + (page ? '/continue' : ''), {
          method: 'POST',
          headers: json,
          body: JSON.stringify(page ? { cursor: page } : { path: '', limit: 1000 }),
        })
        items = result.entries.filter((f: Record<string, string>) => f['.tag'] === 'file')
        page = result.has_more ? result.cursor : ''
      } else {
        const result = await data(page || folder + '/children?$select=id,name,size,file&$top=200')
        items = result.value.filter((f: { file: unknown }) => f.file)
        page = result['@odata.nextLink']
        if (page && !page.startsWith('https://graph.microsoft.com/v1.0/'))
          throw Error('Unexpected OneDrive page.')
      }
      for (const f of items)
        if (allowed(f.name)) files.push({ id: f.id, name: f.name, size: Number(f.size) })
    } while (page)
    return files
  }
  async function read({ id, name, size }: RemoteFile) {
    const limit = name.endsWith('.json') ? 65536 : maxBackup
    if (!allowed(name) || size > limit) throw Error('Unsupported cloud file.')
    let response
    if (provider === 'google')
      response = await request(google + '/' + encodeURIComponent(id) + '?alt=media')
    else if (provider === 'dropbox')
      response = await request(content + 'download', { method: 'POST', headers: argument(name) })
    else {
      const item = await data(
        graph + '/items/' + encodeURIComponent(id) + '?select=id,@microsoft.graph.downloadUrl',
      )
      const url = new URL(item['@microsoft.graph.downloadUrl'])
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.port ||
        !/\.(1drv|sharepoint|onedrive)\.com$/.test(url.hostname)
      )
        throw Error('Unexpected OneDrive download address.')
      response = await fetch(url, {
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: abort(),
      })
    }
    return readLimited(response, limit)
  }
  async function put(name: string, bytes: Uint8Array) {
    if (!allowed(name) || bytes.length > maxBackup) throw Error('Choose a Leafset backup under 48 MB.')
    if (!folder && provider !== 'dropbox') await root()
    const type = name.endsWith('.zip') ? 'application/zip' : 'application/json'
    const body = new Blob([Uint8Array.from(bytes)], { type })
    if (provider === 'google') {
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
    } else if (provider === 'dropbox')
      await request(content + 'upload', {
        method: 'POST',
        headers: {
          ...argument(name, { mode: 'add', mute: true, autorename: false }),
          'Content-Type': 'application/octet-stream',
        },
        body,
      })
    else await request(folder + ':/' + encodeURIComponent(name) + ':/content', { method: 'PUT', body })
  }
  return { list, read, put }
}
