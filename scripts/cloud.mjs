import { randomUUID } from 'node:crypto'
import { check, failure } from './providers.mjs'

const dropboxApi = 'https://api.dropboxapi.com/2/files/'
const dropboxContent = 'https://content.dropboxapi.com/2/files/'
const maxZip = 48 * 1024 * 1024
const links = new Map()
const backupName = (name) =>
  typeof name === 'string' && /^Leafset-[\p{L}\p{N} _-]{1,180}\.zip$/u.test(name)

async function request(url, options, signal, format = 'json') {
  const response = await fetch(url, { ...options, signal, redirect: 'manual' })
  if (response.status === 409 && url === dropboxContent + 'upload') {
    await response.body?.cancel()
    return null
  }
  check(
    response.ok,
    response.status === 401 || response.status === 403
      ? 'Cloud access denied or expired. Disconnect and reconnect in Storage.'
      : 'Cloud storage declined the request (' + response.status + ').',
  )
  const limit = format === 'bytes' ? maxZip : 4 * 1024 * 1024
  check(
    Number(response.headers.get('content-length')) <= limit,
    'Cloud response exceeds the size limit.',
  )
  const parts = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    check(size <= limit, 'Cloud response exceeds the size limit.')
    parts.push(chunk)
  }
  const body = Buffer.concat(parts)
  return format === 'bytes' ? body : JSON.parse(body.toString())
}

function authorization(key) {
  return { Authorization: 'Bearer ' + key }
}

function dropboxList(key, page, signal) {
  return request(
    dropboxApi + (page ? 'list_folder/continue' : 'list_folder'),
    {
      method: 'POST',
      headers: { ...authorization(key), 'Content-Type': 'application/json' },
      body: JSON.stringify(page ? { cursor: page } : { path: '', limit: 100 }),
    },
    signal,
  )
}

function dropboxArgs(value) {
  // Dropbox's API argument is an ASCII HTTP header even when file names use Unicode.
  return JSON.stringify(value).replace(
    /[^\x20-\x7e]/g,
    (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'),
  )
}

async function connect({ provider, key }, signal) {
  check(provider === 'Dropbox', 'Choose a supported cloud provider.')
  check(typeof key === 'string' && /^[!-~]{16,8192}$/.test(key), 'Enter your cloud access token.')
  await dropboxList(key, '', signal)
  const credential = randomUUID(),
    expires = Date.now() + 3600000
  links.set(credential, { key, expires })
  return { credential, provider, expires }
}

async function list({ key }, page, signal) {
  check(
    page === undefined || (typeof page === 'string' && page.length < 16000),
    'Select a valid backup page.',
  )
  const result = await dropboxList(key, page, signal)
  const files = (result.entries || []).filter((f) => f['.tag'] === 'file' && backupName(f.name))
  files.sort((a, b) => b.name.localeCompare(a.name))
  return {
    files: files.map(({ name, size }) => ({ id: name, name, size })),
    nextPageToken: result.has_more ? result.cursor : '',
  }
}

async function read({ key }, name, signal) {
  check(backupName(name), 'Select a Leafset ZIP backup.')
  const zip = await request(
    dropboxContent + 'download',
    {
      method: 'POST',
      headers: { ...authorization(key), 'Dropbox-API-Arg': dropboxArgs({ path: '/' + name }) },
    },
    signal,
    'bytes',
  )
  return { bytes: zip.toString('base64') }
}

async function save({ key }, data, signal) {
  check(
    data.confirm === true &&
      backupName(data.name) &&
      typeof data.bytes === 'string' &&
      data.bytes.length <= Math.ceil(maxZip / 3) * 4,
    'Confirm a Leafset ZIP backup under 48 MB.',
  )
  const body = Buffer.from(data.bytes, 'base64')
  check(body.length <= maxZip && body[0] === 80 && body[1] === 75, 'Choose a ZIP under 48 MB.')
  const headers = { ...authorization(key), 'Content-Type': 'application/octet-stream' }
  const file = await request(
    dropboxContent + 'upload',
    {
      method: 'POST',
      body,
      headers: {
        ...headers,
        'Dropbox-API-Arg': dropboxArgs({
          path: '/' + data.name,
          mode: 'add',
          autorename: false,
          mute: true,
        }),
      },
    },
    signal,
  )
  if (file === null) {
    // A retry can collide with the previous successful write. Never replace another ZIP.
    const existing = await read({ key }, data.name, signal)
    check(existing.bytes === data.bytes, 'A different backup already exists with this name.')
    return { id: data.name }
  }
  return { id: file.id }
}

export async function cloud(route, data, requestSignal) {
  for (const [id, link] of links) if (link.expires <= Date.now()) links.delete(id)
  const signal = AbortSignal.any([AbortSignal.timeout(90000), ...(requestSignal ? [requestSignal] : [])])
  try {
    if (route === 'cloud-connect') return await connect(data, signal)
    if (route === 'cloud-forget') {
      links.delete(data.credential)
      return {}
    }
    const link = links.get(data.credential)
    check(link, 'Cloud connection expired. Reconnect in Storage.')
    if (route === 'cloud-list') return await list(link, data.page, signal)
    if (route === 'cloud-read') return await read(link, data.id, signal)
    check(route === 'cloud-save', 'Unknown cloud storage action.')
    return await save(link, data, signal)
  } catch (error) {
    return failure(error)
  }
}

setInterval(() => {
  for (const [id, link] of links) if (link.expires <= Date.now()) links.delete(id)
}, 60000).unref()
