import { createRemoteJWKSet, jwtVerify } from 'jose'

export const issuer = 'https://identity.anthropic.com/users'
export const claude = {
  authorize: 'https://auth.claude.com/oauth/authorize',
  scope: 'openid email profile',
}
let keys
let validUntil = 0
async function signingKeys() {
  if (keys && Date.now() < validUntil) return keys
  const response = await fetch(issuer + '/.well-known/openid-configuration', {
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw Error('discovery')
  const discovery = await response.json()
  if (discovery.issuer !== issuer) throw Error('issuer')
  const url = new URL(discovery.jwks_uri)
  if (url.origin !== new URL(issuer).origin || url.username || url.password) throw Error('key origin')
  keys = createRemoteJWKSet(url)
  validUntil = Date.now() + 3600000
  return keys
}

// Claude profile sign-in does not authorize Anthropic inference. Discard every
// provider token after verification and never associate accounts by email.
export async function claudeProfile(params, nonce) {
  const response = await fetch('https://auth.claude.com/v1/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error('exchange')
  const { id_token } = await response.json()
  if (!id_token || !nonce) throw Error('missing identity')
  const { payload } = await jwtVerify(id_token, await signingKeys(), {
    algorithms: ['ES256'],
    issuer,
    audience: params.client_id,
    requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
  })
  if (
    payload.nonce !== nonce ||
    payload.aud !== params.client_id ||
    typeof payload.sub !== 'string' ||
    !payload.sub
  )
    throw Error('identity')
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(issuer + '|' + payload.sub),
  )
  const name = typeof payload.name === 'string' ? payload.name.trim().slice(0, 120) : undefined
  const email =
    payload.email_verified === true && typeof payload.email === 'string'
      ? payload.email.slice(0, 254)
      : undefined
  return { avatarSeed: new DataView(bytes).getUint32(0), identity: { name, email } }
}
