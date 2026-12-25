import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { onRequest, validateFeedback } from '../functions/api/feedback.js'

const note = { kind: 'feedback', message: 'Synthetic note' }
const origin = 'https://example.test'
const ip = '192.0.2.1'
const request = (body = JSON.stringify(note), headers = {}) =>
  new Request(origin + '/api/feedback', {
    method: 'POST',
    headers: {
      origin,
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      'x-leafset': 'feedback',
      'cf-connecting-ip': ip,
      ...headers,
    },
    body,
    duplex: 'half',
  })

function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../scripts/insights.sql', import.meta.url), 'utf8'))
  const prepare = (sql, ...params) => ({
    bind: (...args) => prepare(sql, ...args),
    run: () => ({ meta: db.prepare(sql).run(...params) }),
  })
  const batch = (statements) => {
    db.exec('BEGIN')
    try {
      const results = statements.map((statement) => statement.run())
      db.exec('COMMIT')
      return results
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const env = { INSIGHTS: { prepare, batch }, FEEDBACK_LIMIT_KEY: crypto.randomUUID() }
  const post = (body, headers) => onRequest({ env, request: request(body, headers) })
  return { db, env, post }
}

test('Feedback accepts only the chosen topic, message and optional reply address', () => {
  for (const data of [
    null,
    [],
    {},
    { kind: 'issue' },
    { message: '   ' },
    { message: 1 },
    { message: 'a'.repeat(3001) },
    { message: 'a\0b' },
    { message: '\ud800' },
    { email: null },
    { email: 'a@b' },
    { email: 'a@b.test\nbcc:a@b.test' },
    { email: 'a'.repeat(248) + '@b.test' },
    { file: 'synthetic.tex' },
    { id: crypto.randomUUID() },
  ]) {
    assert.equal(validateFeedback(data), null)
    if (data && Object.keys(data).length) assert.equal(validateFeedback({ ...note, ...data }), null)
  }
  const data = { kind: 'contact', message: 'a'.repeat(3000), email: 'a'.repeat(247) + '@b.test' }
  assert.deepEqual(validateFeedback(data), data)
  assert.deepEqual(validateFeedback({ ...note, message: '  Hi\n🌸  ' }), { ...note, message: 'Hi\n🌸' })
})

test('Feedback is write-only, same-origin, cookie-free and bounded even with streamed JSON', async (t) => {
  const { db, post } = fixture(t)
  assert.equal((await onRequest({ request: new Request(origin + '/api/feedback') })).status, 405)
  for (const headers of [
    { origin: 'https://other.test' },
    { 'sec-fetch-site': 'same-site' },
    { 'x-leafset': '' },
    { 'content-type': 'text/plain' },
    { cookie: 'synthetic=test' },
  ])
    assert.equal((await post(undefined, headers)).status, 403)
  assert.equal((await post('{')).status, 400)
  assert.equal((await post(undefined, { 'content-length': '24577' })).status, 400)
  const stream = (size) =>
    new ReadableStream({
      start(controller) {
        const json = new TextEncoder().encode(JSON.stringify(note))
        controller.enqueue(json)
        controller.enqueue(new Uint8Array(size - json.length).fill(32))
        controller.close()
      },
    })
  assert.equal((await post(stream(24577))).status, 400)
  assert.equal(db.prepare('SELECT * FROM feedback').get(), undefined)
  const response = await post(stream(24576))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('set-cookie'), null)
  assert.deepEqual(await response.json(), { ok: true })
  assert.equal(db.prepare('SELECT email FROM feedback').get().email, null)
})

test('The hourly limit is independent of message contents and stores only a keyed bucket', async (t) => {
  const { db, env, post } = fixture(t)
  // Keep the simulated hour ahead of SQLite's real clock even across an hour boundary.
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 3600000 })
  const report = { kind: 'bug', message: '  Synthetic issue  ', email: ' sender@example.test ' }
  assert.equal((await post(JSON.stringify(report))).status, 200)
  assert.deepEqual(
    { ...db.prepare('SELECT kind,message,email FROM feedback').get() },
    { kind: 'bug', message: 'Synthetic issue', email: 'sender@example.test' },
  )
  const statuses = await Promise.all(Array.from({ length: 6 }, async () => (await post()).status))
  assert.deepEqual(statuses.sort(), [200, 200, 200, 200, 429, 429])
  assert.equal(db.prepare('SELECT count(*) AS n FROM feedback').get().n, 5)
  const hour = Math.floor(Date.now() / 3600000)
  assert.deepEqual(
    { ...db.prepare('SELECT * FROM feedback_limits').get() },
    {
      bucket: createHmac('sha256', env.FEEDBACK_LIMIT_KEY)
        .update(ip + '\n' + hour)
        .digest('hex'),
      count: 5,
      expires: (hour + 1) * 3600,
    },
  )
  assert.equal((await post(undefined, { 'cf-connecting-ip': '192.0.2.2' })).status, 200)
  t.mock.timers.tick(3600000)
  assert.equal((await post()).status, 200)
})

test('Missing configuration or a failed limit update leaves no message behind', async (t) => {
  const { db, env, post } = fixture(t)
  for (const config of [{}, { ...env, FEEDBACK_LIMIT_KEY: '' }, { ...env, INSIGHTS: null }])
    assert.equal((await onRequest({ request: request(), env: config })).status, 503)
  assert.equal((await post(undefined, { 'cf-connecting-ip': '' })).status, 503)
  db.exec(`CREATE TRIGGER fail_limit BEFORE INSERT ON feedback_limits
    BEGIN SELECT RAISE(ABORT, 'Synthetic failure'); END;`)
  assert.equal((await post()).status, 503)
  assert.equal(db.prepare('SELECT * FROM feedback').get(), undefined)
})

test('Incoming messages expire old notes and limit buckets in bounded batches', async (t) => {
  const { db, post } = fixture(t)
  db.exec(`
    WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<251)
    INSERT INTO feedback(ts,kind,message) SELECT unixepoch()-91*86400,'contact','old' FROM n;
    INSERT INTO feedback_limits SELECT id,unixepoch()-1,1 FROM feedback;
    INSERT INTO feedback(ts,kind,message) VALUES(unixepoch()-89*86400,'contact','recent');
  `)
  for (const left of [1, 0]) {
    assert.equal((await post()).status, 200)
    assert.equal(db.prepare("SELECT count(*) AS n FROM feedback WHERE message='old'").get().n, left)
    assert.equal(db.prepare("SELECT count(*) AS n FROM feedback WHERE message='recent'").get().n, 1)
    assert.equal(
      db.prepare('SELECT count(*) AS n FROM feedback_limits WHERE expires<=unixepoch()').get().n,
      left,
    )
  }
})
