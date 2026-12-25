import { randomBytes } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = new URL('../private/', import.meta.url)
async function read(file) {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return ''
    throw error
  }
}

// Loopback only. The web deployment uses its own secret store and never imports this module.
export async function localOAuth(origin, env = process.env, dir = root) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) return {}
  const settings = parseEnv(await read(new URL('oauth.env', dir)))
  const config = { ...settings, ...env }
  let googleFile = false
  if (!config.GOOGLE_CLIENT_ID && !config.GOOGLE_CLIENT_SECRET) {
    const file = await read(new URL('google-drive.json', dir))
    if (file) {
      let web
      try {
        web = JSON.parse(file).web
      } catch {
        /* Keep other providers available. */
      }
      if (
        Array.isArray(web?.redirect_uris) &&
        web.redirect_uris.includes(origin + '/api/storage/google/callback') &&
        typeof web.client_id === 'string' &&
        web.client_id.endsWith('.apps.googleusercontent.com') &&
        typeof web.client_secret === 'string' &&
        web.client_secret
      ) {
        config.GOOGLE_CLIENT_ID = web.client_id
        config.GOOGLE_CLIENT_SECRET = web.client_secret
        googleFile = true
      }
    }
  }
  if (!googleFile && !Object.keys(settings).length) return config
  // Never trust an arbitrary Host header to set the callback. A downloaded Google
  // registration has an explicit URI. Other local clients use the pinned origin.
  config.LEAFSET_STORAGE_ORIGIN ||=
    googleFile && !Object.keys(settings).length ? origin : 'http://127.0.0.1:4173'
  if (config.LEAFSET_STORAGE_ORIGIN !== origin || config.LEAFSET_STORAGE_KEY) return config
  const keyFile = new URL('oauth.key', dir)
  const existing = await read(keyFile)
  if (existing) return { ...config, LEAFSET_STORAGE_KEY: existing.trim() }
  await mkdir(dir, { recursive: true, mode: 0o700 })
  try {
    await writeFile(keyFile, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  config.LEAFSET_STORAGE_KEY = (await read(keyFile)).trim()
  return config
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const origin = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || '4173')
  const config = await localOAuth(origin)
  console.log('Leafset connections at ' + origin)
  for (const [name, prefix, callback] of [
    ['Google Drive', 'GOOGLE', '/api/storage/google/callback'],
    ['Dropbox', 'DROPBOX', '/api/storage/dropbox/callback'],
    ['OneDrive', 'ONEDRIVE', '/api/storage/onedrive/callback'],
    ['Claude', 'CLAUDE', '/api/auth/claude/callback'],
  ]) {
    const ready =
      config.LEAFSET_STORAGE_ORIGIN === origin &&
      /^[a-f0-9]{64}$/i.test(config.LEAFSET_STORAGE_KEY || '') &&
      config[prefix + '_CLIENT_ID'] &&
      config[prefix + '_CLIENT_SECRET']
    console.log(
      name +
        ' · ' +
        (ready ? 'local settings present' : 'registration missing or mismatched') +
        ' · ' +
        origin +
        callback,
    )
  }
  try {
    const response = await fetch(origin + '/api/storage/config', {
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
    })
    if (!response.ok)
      console.log(
        'The running server does not expose storage sign-in. Restart the local server after saving your work.',
      )
    else
      console.log(
        'Running storage providers · ' + ((await response.json()).providers.join(', ') || 'none'),
      )
  } catch {
    console.log('No local storage endpoint responded.')
  }
}
