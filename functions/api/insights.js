import { events, reasons, engines, browsers, platforms } from '../../src/metrics.ts'

const limit = 12288
const reply = (status) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
const number = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max
const exact = (obj, keys) =>
  obj &&
  typeof obj === 'object' &&
  !Array.isArray(obj) &&
  Object.keys(obj).every((k) => keys.includes(k))

export function valid(body) {
  if (!exact(body, ['id', 'event', 'reason', 'detail'])) return false
  const { event, reason, detail: d } = body
  const aggregate = exact(body, ['event', 'reason'])
  if (
    !aggregate &&
    (typeof body.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(body.id))
  )
    return false
  if (event === 'forget') return !aggregate && Object.keys(body).length === 2
  if (
    !events.includes(event) ||
    !reasons.includes(reason) ||
    ['visit', 'active', 'project', 'built', 'download', 'joined'].includes(event) !== (reason === 'ok')
  )
    return false
  if (aggregate) return event !== 'active' && event !== 'report'
  if (
    !exact(d, [
      'browser',
      'major',
      'os',
      'screen',
      'width',
      'height',
      'cores',
      'memory',
      'online',
      'engine',
      'count',
      'bytes',
      'largest',
      'ms',
      'line',
      'column',
      'files',
    ])
  )
    return false
  if (
    !browsers.includes(d.browser) ||
    !platforms.includes(d.os) ||
    !engines.includes(d.engine) ||
    !['phone', 'tablet', 'desktop'].includes(d.screen) ||
    typeof d.online !== 'boolean'
  )
    return false
  if (
    !number(d.major, 9999) ||
    !number(d.width, 32768) ||
    !number(d.height, 32768) ||
    !number(d.memory, 1024) ||
    !number(d.cores, 1024) ||
    !number(d.count, 100000) ||
    !number(d.bytes, 1e11) ||
    !number(d.largest, d.bytes) ||
    !number(d.ms, 3600000) ||
    !number(d.line, 1e7) ||
    !number(d.column, 1e7)
  )
    return false
  if (d.files === undefined) return true
  return (
    event === 'report' &&
    Array.isArray(d.files) &&
    d.files.length <= Math.min(d.count, 24) &&
    d.files.every(
      (f) =>
        exact(f, ['name', 'bytes']) &&
        number(f.bytes, d.largest) &&
        typeof f.name === 'string' &&
        f.name.length > 0 &&
        f.name.length <= 160 &&
        !/[\u0000-\u001f/\\\u202a-\u202e\u2066-\u2069]/.test(f.name) &&
        !f.name.startsWith('.'),
    )
  )
}
async function read(request) {
  if (!request.body || Number(request.headers.get('content-length')) > limit) return
  const reader = request.body.getReader()
  const data = new Uint8Array(limit)
  let used = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (used + value.length > limit) {
      await reader.cancel()
      return
    }
    data.set(value, used)
    used += value.length
  }
  return JSON.parse(new TextDecoder().decode(data.subarray(0, used)))
}
export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return reply(405)
  if (
    request.headers.get('origin') !== new URL(request.url).origin ||
    request.headers.get('content-type') !== 'application/json' ||
    request.headers.get('sec-fetch-site') !== 'same-origin'
  )
    return reply(403)
  let data
  try {
    data = await read(request)
  } catch {
    return reply(400)
  }
  if (!valid(data)) return reply(400)
  if (
    data.event !== 'forget' &&
    (request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1')
  )
    return reply(204)
  const db = env.INSIGHTS
  if (!db) return reply(503)
  try {
    const { id, event, reason, detail } = data
    if (!id) {
      await db
        .prepare(
          "INSERT INTO analytics_daily(day,event,reason,count) VALUES (date('now'),?,?,1) " +
            'ON CONFLICT(day,event,reason) DO UPDATE SET count=count+1',
        )
        .bind(event, reason)
        .run()
      return reply(204)
    }
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id))
    const visitor = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
    const sql = (text, ...args) => db.prepare(text).bind(...args)
    if (event === 'forget') {
      await db.batch([
        sql('DELETE FROM events WHERE visitor=?', visitor),
        sql('DELETE FROM visitors WHERE id=?', visitor),
      ])
      return reply(204)
    }
    const release = /^[a-f0-9]{40}$/.test(env.CF_PAGES_COMMIT_SHA || '')
      ? env.CF_PAGES_COMMIT_SHA.slice(0, 10)
      : 'local'
    const statements = [
      sql(
        'INSERT INTO visitors VALUES (?,unixepoch(),unixepoch()) ON CONFLICT(id) DO UPDATE SET last_seen=unixepoch() WHERE last_seen <= unixepoch()-60',
        visitor,
      ),
    ]
    if (event !== 'active')
      statements.push(
        sql(
          'INSERT INTO events(ts,visitor,release,event,reason,detail) SELECT unixepoch(),?,?,?,?,? WHERE (SELECT count(*) FROM events WHERE visitor=? AND ts>unixepoch()-60)<24',
          visitor,
          release,
          event,
          reason,
          JSON.stringify(detail),
          visitor,
        ),
      )
    statements.push(
      db.prepare(
        'DELETE FROM events WHERE id IN (SELECT id FROM events WHERE ts<=unixepoch()-2592000 LIMIT 250)',
      ),
      db.prepare(
        'DELETE FROM visitors WHERE id IN (SELECT id FROM visitors WHERE last_seen<=unixepoch()-2592000 LIMIT 250)',
      ),
    )
    const written = await db.batch(statements)
    return reply(event !== 'active' && !written[1].meta.changes ? 429 : 204)
  } catch {
    return reply(503)
  }
}
