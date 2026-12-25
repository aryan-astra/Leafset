import { createRemoteJWKSet, jwtVerify } from 'jose'

export const issuer = 'https://identity.anthropic.com/users'
export const claude = {
  authorize: 'https://auth.claude.com/oauth/authorize',
  scope: 'openid email profile',
}
let keys
let validUntil = 0
// Only these fixed categories may leave the callback. Never forward a token,
// upstream response, claim, or error string to the browser.
export class ClaudeSignInError extends Error {}
async function signingKeys() {
  if (keys && Date.now() < validUntil) return keys
  const response = await fetch(issuer + '/.well-known/openid-configuration', {
    redirect: 'manual',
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
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new ClaudeSignInError('unreachable')
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const code = body?.error?.type ?? body?.error
    if (code === 'invalid_client') throw new ClaudeSignInError('registration')
    if (code === 'invalid_grant') throw new ClaudeSignInError('expired')
    throw new ClaudeSignInError(response.status >= 500 ? 'unreachable' : 'exchange')
  }
  const { id_token } = await response.json()
  if (!id_token || !nonce) throw new ClaudeSignInError('identity')
  const jwks = await signingKeys().catch(() => {
    throw new ClaudeSignInError('discovery')
  })
  const { payload } = await jwtVerify(id_token, jwks, {
    algorithms: ['ES256'],
    issuer,
    audience: params.client_id,
    requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
  }).catch(() => {
    throw new ClaudeSignInError('signature')
  })
  // OIDC permits a single audience as a string or a one-element array.
  // jose checks membership above. Leafset trusts no additional audiences.
  const recipients = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
  if (
    payload.nonce !== nonce ||
    recipients.length !== 1 ||
    recipients[0] !== params.client_id ||
    (payload.azp !== undefined && payload.azp !== params.client_id) ||
    typeof payload.sub !== 'string' ||
    !payload.sub
  )
    throw new ClaudeSignInError('identity')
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
