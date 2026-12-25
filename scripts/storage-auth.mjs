import { claude, claudeProfile, ClaudeSignInError, issuer } from './claude-identity.mjs'
// Both Pages and the loopback server use the same authorization-code flow.
// The application server never needs to receive a project or a folder listing.
const providers = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/drive.file',
    extra: { access_type: 'offline', prompt: 'select_account consent' },
  },
  dropbox: {
    authorize: 'https://www.dropbox.com/oauth2/authorize',
    token: 'https://api.dropboxapi.com/oauth2/token',
    scope: 'account_info.read files.metadata.read files.content.read files.content.write',
    extra: { token_access_type: 'offline' },
  },
}
const utf8 = new TextEncoder()
const base64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
const decode = (text) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
const random = (n = 32) => crypto.getRandomValues(new Uint8Array(n))
const hash = async (text) => base64(await crypto.subtle.digest('SHA-256', utf8.encode(text)))
async function exchange(provider, params) {
  const result = await fetch(provider.token, {
    method: 'POST',
    body: new URLSearchParams(params),
    redirect: 'manual',
    signal: AbortSignal.timeout(20000),
  })
  if (!result.ok) throw Error('exchange')
  const tokens = await result.json()
  if (!tokens.access_token || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0)
    throw Error('grant')
  return tokens
}
async function identify(id, token) {
  const url = {
    google: 'https://www.googleapis.com/drive/v3/about?fields=user(permissionId)',
    dropbox: 'https://api.dropboxapi.com/2/users/get_current_account',
  }[id]
  const response = await fetch(url, {
    method: id === 'dropbox' ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token },
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error('account')
  const profile = await response.json()
  const stable = id === 'google' ? profile.user?.permissionId : profile.account_id
  if (typeof stable !== 'string' || !stable) throw Error('account')
  return hash('leafset/storage/1/' + id + '/' + stable)
}
const ttl = 30 * 24 * 3600
export async function storageAuth(request, env) {
  const url = new URL(request.url)
  const identity = url.pathname.match(
    /^\/api\/auth\/(claude)\/(start|callback|session|cancel|disconnect)$/,
  )
  const path =
    identity ||
    url.pathname.match(/^\/api\/storage\/(google|dropbox)\/(start|callback|access|disconnect)$/)
  const headers = new Headers({
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-origin',
  })
  const json = (value, status = 200) => Response.json(value, { status, headers })
  const origin = env.LEAFSET_STORAGE_ORIGIN
  const allowed =
    origin === url.origin &&
    (url.protocol === 'https:' || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
  const configured = (id) =>
    !!(
      allowed &&
      /^[a-f0-9]{64}$/i.test(env.LEAFSET_STORAGE_KEY || '') &&
      env[id.toUpperCase() + '_CLIENT_ID'] &&
      env[id.toUpperCase() + '_CLIENT_SECRET']
    )
  if (url.pathname === '/api/storage/config' && request.method === 'GET')
    return json({ providers: Object.keys(providers).filter(configured), claude: configured('claude') })
  if (!path) return json({}, 404)
  const [, id, action] = path
  const callback = action === 'callback'
  if (
    !allowed ||
    (callback
      ? request.method !== 'GET'
      : request.method !== 'POST' ||
        request.headers.get('origin') !== origin ||
        request.headers.get('x-leafset') !== (identity ? 'profile' : 'storage'))
  )
    return json({}, 403)
  const prefix = (url.protocol === 'https:' ? '__Host-' : '') + 'ls-' + id + '-'
  const cookies = new Map(
    (request.headers.get('cookie') || '').split(/;\s*/).map((pair) => pair.split('=')),
  )
  function write(name, value, seconds) {
    headers.append(
      'set-cookie',
      prefix +
        name +
        '=' +
        value +
        '; Path=/; HttpOnly; SameSite=' +
        (name === 'state' ? 'Lax' : 'Strict') +
        '; Max-Age=' +
        seconds +
        (url.protocol === 'https:' ? '; Secure' : ''),
    )
  }
  if (action === 'disconnect') {
    write(identity ? 'profile' : 'grant', '', 0)
    write('state', '', 0)
    return json({ ok: true })
  }
  if (!configured(id))
    return json({ error: 'Sign-in is unavailable here. Check the connection and retry.' }, 503)
  const provider = identity ? claude : providers[id]
  const client_id = env[id.toUpperCase() + '_CLIENT_ID']
  const client_secret = env[id.toUpperCase() + '_CLIENT_SECRET']
  const redirect_uri = origin + (identity ? '/api/auth/' : '/api/storage/') + id + '/callback'
  const key = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(env.LEAFSET_STORAGE_KEY.match(/../g), (v) => parseInt(v, 16)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  )
  const params = (name, iv) => ({
    name: 'AES-GCM',
    iv,
    additionalData: utf8.encode(redirect_uri + '|' + client_id + '|' + name),
  })
  async function seal(name, payload, seconds) {
    const iv = random(12)
    const bytes = await crypto.subtle.encrypt(
      params(name, iv),
      key,
      utf8.encode(JSON.stringify({ ...payload, until: Date.now() + seconds * 1000 })),
    )
    const value = base64(iv) + '.' + base64(bytes)
    if (value.length > 3950) throw Error('size')
    write(name, value, seconds)
  }
  async function open(name) {
    const [iv, body] = cookies.get(prefix + name).split('.')
    const plain = await crypto.subtle.decrypt(params(name, decode(iv)), key, decode(body))
    const value = JSON.parse(new TextDecoder().decode(plain))
    if (!(value.until > Date.now())) throw Error('expired')
    return value
  }
  if (action === 'cancel') {
    try {
      const pending = await open('state')
      if (pending.state === request.headers.get('x-leafset-state')) write('state', '', 0)
    } catch {
      /* Already cancelled or expired. Preserve any existing profile. */
    }
    return json({ ok: true })
  }
  if (action === 'session') {
    try {
      const { identity, avatarSeed, until } = await open('profile')
      return json({ identity, avatarSeed, remainingMs: until - Date.now() })
    } catch {
      return json({})
    }
  }
  if (action === 'start') {
    const state = base64(random()),
      verifier = base64(random(48))
    const expected = request.headers.get('x-account') || ''
    if (expected && !/^[\w-]{43}$/.test(expected)) return json({}, 400)
    const nonce = identity ? base64(random()) : undefined
    await seal('state', { state, verifier, expected, nonce }, 600)
    const query = new URLSearchParams({
      client_id,
      redirect_uri,
      state,
      response_type: 'code',
      code_challenge: await hash(verifier),
      code_challenge_method: 'S256',
      scope: provider.scope,
      ...provider.extra,
      ...(nonce ? { nonce } : {}),
    })
    return json({ url: provider.authorize + '?' + query, state })
  }
  if (callback) {
    const returned = url.searchParams.get('state')
    // A missing cookie or a second tab can invalidate the original request.
    // Notify only its waiting tab of failure. Success still requires the cookie.
    let state = identity && /^[\w-]{43}$/.test(returned) ? returned : '',
      ok = false
    let issue
    try {
      const pending = await open('state')
      if (pending.state !== returned) throw Error('state')
      state = pending.state
      write('state', '', 0)
      if (identity) {
        if (url.searchParams.get('iss') !== issuer) throw new ClaudeSignInError('issuer')
        if (url.searchParams.has('error')) throw new ClaudeSignInError('permission')
        issue = 'exchange'
      }
      const code = url.searchParams.get('code')
      if (!code || url.searchParams.has('error')) throw Error('denied')
      const grant = {
        code,
        client_id,
        client_secret,
        redirect_uri,
        code_verifier: pending.verifier,
        grant_type: 'authorization_code',
      }
      if (identity) {
        const profile = await claudeProfile(grant, pending.nonce)
        issue = 'session'
        await seal('profile', profile, 8 * 3600)
        issue = undefined
      } else {
        const result = await exchange(provider, grant)
        if (!result.refresh_token) throw Error('offline')
        const account = await identify(id, result.access_token)
        if (pending.expected && pending.expected !== account) throw Error('wrong account')
        await seal('grant', { account, refresh: result.refresh_token }, ttl)
      }
      ok = true
    } catch (error) {
      if (error instanceof ClaudeSignInError) issue = error.message
      /* Never echo a provider error, query string, account or grant. */
    }
    const nonce = base64(random(16))
    headers.set('content-type', 'text/html; charset=utf-8')
    headers.set(
      'content-security-policy',
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; script-src 'nonce-" + nonce + "'",
    )
    return new Response(
      '<!doctype html><meta name="viewport" content="width=device-width"><title>Leafset</title><p>' +
        (ok ? 'Connected.' : 'Connection incomplete.') +
        ' Return to Leafset.</p><script nonce="' +
        nonce +
        '">history.replaceState(null,"","/");new BroadcastChannel("leafset-authorize").postMessage(' +
        JSON.stringify({ state, ok, issue }) +
        ');window.close()</script>',
      { headers },
    )
  }
  let grant
  try {
    grant = await open('grant')
  } catch {
    return json({ error: 'Reconnect this storage account.' }, 401)
  }
  if (request.headers.get('x-account') && request.headers.get('x-account') !== grant.account)
    return json({ error: 'Reconnect the same storage account.' }, 409)
  try {
    const result = await exchange(provider, {
      client_id,
      client_secret,
      refresh_token: grant.refresh,
      grant_type: 'refresh_token',
    })
    if (result.refresh_token)
      await seal('grant', { account: grant.account, refresh: result.refresh_token }, ttl)
    return json({
      account: grant.account,
      token: result.access_token,
      expires: Date.now() + result.expires_in * 1000,
    })
  } catch {
    return json({ error: 'Could not renew storage access. Retry or reconnect.' }, 401)
  }
}
