import { readLimitedText } from '../../scripts/literature.mjs'

export const feedbackBodyLimit = 24 * 1024

const reply = (status) =>
  Response.json({ ok: status === 200 }, { status, headers: { 'Cache-Control': 'no-store' } })

export function validateFeedback(body) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !['kind', 'message', 'email'].includes(key)) ||
    !['feedback', 'bug', 'contact'].includes(body.kind) ||
    typeof body.message !== 'string'
  )
    return null
  const message = body.message.trim()
  if (
    !message ||
    message.length > 3000 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff]/u.test(message)
  )
    return null
  const data = { kind: body.kind, message }
  if (body.email !== undefined) {
    if (typeof body.email !== 'string' || /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(body.email))
      return null
    const email = body.email.trim()
    if (email.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) return null
    data.email = email
  }
  return data
}

async function hourBucket(secret, address, hour) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(address + '\n' + hour))
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return reply(405)
  const { headers } = request
  if (
    headers.get('origin') !== new URL(request.url).origin ||
    headers.get('sec-fetch-site') !== 'same-origin' ||
    headers.get('x-leafset') !== 'feedback' ||
    headers.get('content-type') !== 'application/json' ||
    headers.has('cookie')
  )
    return reply(403)

  let data
  try {
    data = validateFeedback(JSON.parse(await readLimitedText(request, feedbackBodyLimit)))
  } catch {
    return reply(400)
  }
  if (!data) return reply(400)

  const db = env?.INSIGHTS
  const secret = env?.FEEDBACK_LIMIT_KEY
  const ip = headers.get('cf-connecting-ip')
  if (!db || typeof secret !== 'string' || !secret.trim() || !ip) return reply(503)
  try {
    const hour = Math.floor(Date.now() / 3600000)
    const bucket = await hourBucket(secret, ip, hour)
    // A single D1 transaction checks and consumes the allowance. Messages have no bucket column.
    const [insert] = await db.batch([
      db
        .prepare(
          'INSERT INTO feedback(ts,kind,message,email) SELECT unixepoch(),?,?,? ' +
            'WHERE coalesce((SELECT count FROM feedback_limits WHERE bucket=?),0)<5',
        )
        .bind(data.kind, data.message, data.email ?? null, bucket),
      db
        .prepare(
          'INSERT INTO feedback_limits(bucket,expires,count) VALUES(?,?,1) ' +
            'ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<5',
        )
        .bind(bucket, (hour + 1) * 3600),
      db.prepare(
        'DELETE FROM feedback_limits WHERE bucket IN (SELECT bucket FROM feedback_limits WHERE expires<=unixepoch() LIMIT 250)',
      ),
      db.prepare(
        'DELETE FROM feedback WHERE id IN (SELECT id FROM feedback WHERE ts<unixepoch()-7776000 LIMIT 250)',
      ),
    ])
    if (insert.meta.changes === 0) return reply(429)
    return reply(insert.meta.changes === 1 ? 200 : 503)
  } catch {
    return reply(503)
  }
}
