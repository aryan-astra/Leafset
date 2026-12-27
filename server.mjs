import { brandFiles } from './scripts/brand-files.mjs'
import { storageHttp } from './scripts/storage-http.mjs'
import { repositoryStats } from './scripts/repository.mjs'
import { agent, mcp } from './scripts/agent.mjs'
import { reviewPrompt } from './scripts/prompts.mjs'
import { loadChatGPT, planApprovals, planConfig, planModels, planResponse } from './scripts/chatgpt.mjs'
import { cloud } from './scripts/cloud.mjs'
import { callback, connection } from './scripts/connections.mjs'
import { literature } from './scripts/literature.mjs'
import { feedbackProxy } from './scripts/feedback-proxy.mjs'
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'

const root = fileURLToPath(new URL('.', import.meta.url))
const embedded = Boolean(process.versions.electron && process.type === 'browser')
let desktop
const port = Number(process.env.LEAFSET_PORT || 4173)
const host = '127.0.0.1:' + port
const sdk = join(root, '.cache/siwc/packages/local/dist/index.js')
const available = !embedded && process.platform === 'win32' && existsSync(sdk)
const session = randomUUID()
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
}
const system = join(
  process.env.SystemRoot || 'C:\\Windows',
  'System32',
  'WindowsPowerShell',
  'v1.0',
  'powershell.exe',
)
// Only pass the protected payload through pipes. Never put it in argv or logs.
function dpapi(op, bytes) {
  return new Promise((resolve, reject) => {
    const script =
      "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" +
      op +
      '($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))'
    const child = execFile(
      system,
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 12000 },
      (err, out) => {
        if (err || !out) reject(Error('Windows credential storage unavailable.'))
        else resolve(Buffer.from(out, 'base64'))
      },
    )
    child.stdin.on('error', () => reject(Error('Could not access Windows credential storage.')))
    child.stdin.end(Buffer.from(bytes).toString('base64'))
  })
}
const storage = {
  id: 'leafset.windows.dpapi.v1',
  isAvailable: () => available && existsSync(system),
  encrypt: (text) => dpapi('Protect', text),
  decrypt: async (bytes) => (await dpapi('Unprotect', bytes)).toString('utf8'),
}
if (!embedded && process.argv.includes('--check-store')) {
  const sample = randomUUID()
  if ((await storage.decrypt(await storage.encrypt(sample))) !== sample)
    throw Error('DPAPI check failed')
  console.log('Windows account storage round trip passed')
  process.exit(0)
}
const client = available
  ? (await loadChatGPT()).createChatGPT({
      ...planConfig,
      credentialEncryption: storage,
    })
  : null
const approvals = client && planApprovals(client)
let busy = false
let questions = 0
async function api(route, data, signal) {
  if (route.startsWith('agent-')) return agent(route, data, signal)
  if (route.startsWith('cloud-')) return cloud(route, data, signal)
  if (route === 'literature') return literature(data, signal)
  if (
    [
      'transcribe',
      'sarvam-tool',
      'add-key',
      'check-key',
      'restore-links',
      'start-auth',
      'stop-auth',
      'auth-result',
      'forget',
      'drive-list',
      'drive-save',
      'drive-read',
    ].includes(route)
  )
    return connection(route, data, signal, host)
  const keyed = Object.hasOwn(data, 'credential')
  if (Object.hasOwn(data, 'planApproval')) {
    const approved = approvals?.signal(data.planApproval)
    if (!approved) return { stalePlan: true }
    signal = AbortSignal.any([signal, approved])
  }
  if (!client && !keyed)
    return route === 'ask' || route === 'edit'
      ? { error: 'ChatGPT is unavailable. Run Leafset setup and reconnect in Settings.' }
      : { status: 'unavailable', sharing: false }
  if (route === 'cancel') {
    client.cancelSignIn()
    return {}
  }
  if (route === 'disconnect') {
    await client.disconnect()
    return { status: 'disconnected', sharing: false }
  }
  if (route === 'session' || route === 'signin') {
    const state =
      route === 'signin'
        ? await client.signIn({
            signal,
            reconsent: data.reconsent === true,
            newProfile: data.newProfile === true,
          })
        : await client.getSession()
    if (signal.aborted) return { stalePlan: true }
    const avatarSeed =
      state.status === 'connected' && state.profileId
        ? createHash('sha256').update(state.profileId).digest().readUInt32LE(0)
        : undefined
    // Only return the session's approved display fields. Keep identifiers and credentials here.
    const identity =
      state.status === 'connected' && state.identity
        ? { name: state.identity.name?.trim(), email: state.identity.email?.trim() }
        : undefined
    const pairing =
      data.pairing === true
        ? { profileLabel: state.profileLabel, approval: approvals.current(state) }
        : {}
    return { status: state.status, sharing: state.sharing, avatarSeed, identity, ...pairing }
  }
  if (route === 'models') {
    // listModels already checks the current profile and sharing grant. A
    // separate getSession would decrypt the Windows store twice per refresh.
    try {
      return { models: await planModels(client, signal) }
    } catch (error) {
      if (['sign_in_required', 'sharing_not_enabled'].includes(error.code))
        return { error: 'Reconnect your ChatGPT plan in Settings.' }
      throw error
    }
  }
  const readOnly = route === 'ask'
  if (
    (!readOnly && (route !== 'edit' || typeof data?.target !== 'string')) ||
    !data?.request ||
    data.confirm !== true
  )
    throw Error('Invalid request')
  if (readOnly && questions >= 3) return { error: 'Wait for an active question to finish.' }
  if (!readOnly && busy) return { error: 'Finish the current edit before starting another.' }
  if (readOnly) questions++
  else busy = true
  try {
    const prompt = reviewPrompt(readOnly, data)
    if (keyed) return await connection(route, data, signal, host, prompt)
    return await planResponse(client, data, prompt, signal)
  } finally {
    if (readOnly) questions--
    else busy = false
  }
}
export const server = createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0]
  const cookies = (req.headers.cookie || '').split(/;\s*/)
  const json = (value) => {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(value))
  }
  const deny = () => {
    res.statusCode = 403
    res.end()
  }
  const inbound = 'http://' + req.headers.host
  if (
    req.method === 'GET' &&
    ((req.headers.host === host && url === '/' && /[?&]state=/.test(req.url)) ||
      (req.headers.host === 'localhost:' + port && /^\/authorize\/[a-f0-9-]+$/.test(url)))
  ) {
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', 'no-store')
    const ok = await callback(new URL(inbound + req.url))
    res.writeHead(303, { Location: ok ? '/connected' : '/cancelled' })
    return res.end()
  }
  if (
    req.method === 'GET' &&
    [host, 'localhost:' + port].includes(req.headers.host) &&
    ['/connected', '/cancelled'].includes(url)
  ) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    return res.end(
      (url === '/connected' ? 'Authorized.' : 'Authorization incomplete.') +
        ' Return to Leafset to continue. You can close this tab.',
    )
  }
  // Only the embedded session may load the desktop workspace. OAuth redirects
  // above and the independently authorized local MCP endpoint work externally.
  if (desktop && url !== '/mcp' && req.headers['x-leafset-desktop'] !== desktop.token) return deny()
  if (
    req.headers.host === host &&
    (url.startsWith('/api/storage/') || url.startsWith('/api/auth/claude/'))
  ) {
    delete req.headers['x-leafset-desktop']
    return storageHttp(req, res, desktop?.configDir)
  }
  const navigation =
    req.method === 'GET' &&
    ['/', '/index.html', '/privacy', '/terms'].includes(url) &&
    req.headers['sec-fetch-mode'] === 'navigate' &&
    req.headers['sec-fetch-dest'] === 'document'
  if (req.headers.host !== host || (req.headers['sec-fetch-site'] === 'cross-site' && !navigation))
    return deny()
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self' https://www.googleapis.com https://api.dropboxapi.com https://content.dropboxapi.com; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  )
  if (req.method === 'GET' && url === '/api/repository') return json(await repositoryStats())
  if (url === '/mcp') {
    if (req.headers.origin && req.headers.origin !== 'http://' + host) return deny()
    return mcp(req, res)
  }
  if (url.startsWith('/api/')) {
    if (
      req.method !== 'POST' ||
      req.headers.origin !== 'http://' + host ||
      !cookies.includes('leafset=' + session) ||
      req.headers['content-type'] !== 'application/json'
    )
      return deny()
    const abort = new AbortController()
    res.on('close', () => abort.abort())
    if (url === '/api/feedback') {
      res.statusCode = await feedbackProxy(req, abort.signal)
      return json({ ok: res.statusCode >= 200 && res.statusCode < 300 })
    }
    try {
      const limit = ['/api/drive-save', '/api/cloud-save'].includes(url)
        ? 68_000_000
        : url === '/api/transcribe' || url === '/api/sarvam-tool'
          ? 2_810_000
          : 480000
      let body = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        body += part
        if (body.length > limit) return deny()
      }
      return json(await api(url.slice(5), JSON.parse(body), abort.signal))
    } catch (err) {
      return json({
        error:
          err.name === 'ChatGPTError'
            ? err.message.slice(0, 300)
            : 'ChatGPT could not complete this request. Check your sign-in, plan access and connection.',
      })
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return deny()
  let file
  if (['/', '/index.html', '/privacy', '/terms'].includes(url)) {
    res.setHeader('Set-Cookie', 'leafset=' + session + '; HttpOnly; SameSite=Strict; Path=/')
    file = 'dist/index.html'
  } else if (/^\/assets\/[\w.-]+$/.test(url)) file = 'dist' + url
  else if (brandFiles.includes(url.slice(1))) file = 'dist' + url
  else if (desktop && url === '/THIRD-PARTY-NOTICES.txt') file = 'dist' + url
  else if (/^\/core\/busytex\/[\w.-]+$/.test(url)) {
    file = 'public' + url
    if (!desktop) res.setHeader('Cache-Control', 'private, max-age=86400')
  } else if (url === '/chatgpt.svg') file = '.cache/siwc/assets/brand/chatgpt-button-black-21.svg'
  if (desktop?.web && file?.startsWith('dist/')) {
    const content = desktop.web.get(file.slice(5))
    if (!content) {
      res.statusCode = 404
      return res.end()
    }
    res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream')
    res.setHeader('Content-Length', content.length)
    return res.end(content)
  }
  const path =
    file &&
    (desktop && file.startsWith('public/') ? join(desktop.resources, file.slice(7)) : join(root, file))
  if (!path || !existsSync(path) || !statSync(path).isFile()) {
    res.statusCode = 404
    return res.end()
  }
  res.setHeader('Content-Type', mime[extname(path)] || 'application/octet-stream')
  res.setHeader('Content-Length', statSync(path).size)
  createReadStream(path)
    .on('error', () => res.destroy())
    .pipe(res)
})

export function startDesktop(options) {
  if (!embedded || !options.token || !options.resources || desktop)
    throw Error('Invalid desktop server configuration.')
  desktop = options
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve('http://' + host)
    })
  })
}
if (!embedded) server.listen(port, '127.0.0.1', () => console.log('Leafset on http://' + host))
