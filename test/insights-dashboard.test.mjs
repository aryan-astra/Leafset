import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { request } from 'node:http'
import { dashboard, sql } from '../scripts/insights.mjs'

test('default analytics and feedback are bounded and independent of opt-in records', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(await readFile(new URL('../scripts/insights.sql', import.meta.url), 'utf8'))
  db.exec(`
    INSERT INTO analytics_daily VALUES
      (date('now'), 'visit', 'ok', 7),
      (date('now', '-29 days'), 'build', 'syntax', 3),
      (date('now', '-30 days'), 'download', 'ok', 4);
    INSERT INTO feedback(ts,kind,message,email) VALUES
      (unixepoch()-7776001,'bug','expired',NULL),
      (unixepoch()-7775000,'contact','oldest',NULL),
      (unixepoch(),'feedback','<img>','example@example.test');
  `)
  const analytics = db.prepare(sql.analytics).all()
  assert.deepEqual(
    analytics.map(({ event, reason, count }) => [event, reason, count]),
    [
      ['visit', 'ok', 7],
      ['build', 'syntax', 3],
    ],
  )
  assert.equal(db.prepare(sql.daily).all().length, 0)
  const feedback = db.prepare(sql.feedback)
  assert.deepEqual(
    feedback.all().map((r) => r.message),
    ['<img>', 'oldest'],
  )
  assert.equal(feedback.get().email, 'example@example.test')
  const insert = db.prepare("INSERT INTO feedback(ts,kind,message) VALUES(unixepoch(),'bug',?)")
  for (let i = 0; i < 101; i++) insert.run(String(i))
  const rows = feedback.all()
  assert.equal(rows.length, 100)
  assert.equal(rows[0].message, '100')
  assert.equal(rows.at(-1).message, '1')
})

test('the dashboard reads the D1 schema with bounded reports and separate failure counts', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(await readFile(new URL('../scripts/insights.sql', import.meta.url), 'utf8'))
  db.exec("INSERT INTO visitors VALUES ('synthetic', unixepoch(), unixepoch())")
  const insert = db.prepare(
    "INSERT INTO events(ts,visitor,release,event,reason,detail) VALUES (unixepoch()-?,'synthetic','a12',?,?,?)",
  )
  const sample = {
    browser: 'Chrome',
    os: 'Windows',
    screen: 'desktop',
    engine: 'pdfLaTeX',
    count: 2,
    bytes: 112,
    largest: 100,
    ms: 50,
  }
  insert.run(0, 'built', 'ok', JSON.stringify(sample))
  insert.run(1, 'build', 'syntax', JSON.stringify(sample))
  insert.run(
    2,
    'report',
    'syntax',
    JSON.stringify({ ...sample, files: [{ name: '<img>.tex', bytes: 100 }] }),
  )
  insert.run(2592001, 'build', 'offline', JSON.stringify(sample))
  const result = Object.fromEntries(
    Object.entries(sql).map(([key, query]) => {
      assert.match(query, /^SELECT /)
      assert.doesNotMatch(query, /;/)
      return [key, db.prepare(query).all()]
    }),
  )
  assert.equal(result.overview[0].active_5m, 1)
  assert.equal(result.overview[0].enrollments, 1)
  assert.equal(result.usage[0].builds, 1)
  assert.equal(result.usage[0].failures, 1)
  assert.equal(result.usage[0].files, 4)
  assert.equal(result.usage[0].bytes, 224)
  assert.equal(result.errors.length, 1)
  assert.equal(result.errors[0].total, 1)
  assert.equal(result.recent.length, 1)
  assert.equal(result.reports.length, 1)
  assert.equal(JSON.parse(result.reports[0].detail).files[0].name, '<img>.tex')
  assert.equal(JSON.stringify(result).includes('synthetic'), false)
})

test('the loopback reader requires a valid session and exact browser origin', async (t) => {
  let calls = 0
  const { server, url } = await dashboard(async () => {
    if (++calls > 1) throw Error('sensitive information')
    return { daily: [] }
  })
  t.after(() => server.close())
  assert.equal(server.address().address, '127.0.0.1')
  const { origin, hash } = new URL(url)
  const html = await fetch(origin)
  assert.equal(html.headers.get('cache-control'), 'no-store')
  assert.match(html.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  const page = await html.text()
  assert.ok(!page.includes(hash.slice(1)))
  assert.doesNotMatch(page, /innerHTML|localStorage|sessionStorage/)
  const options = { origin, 'sec-fetch-site': 'same-origin', authorization: 'Bearer ' + hash.slice(1) }
  function submit(headers, path = '/snapshot') {
    return new Promise((resolve, reject) => {
      const req = request(origin + path, { method: 'POST', headers }, (res) => {
        let body = ''
        res.on('data', (chunk) => (body += chunk))
        res.on('end', () => resolve({ status: res.statusCode, body }))
      })
      req.on('error', reject)
      req.end()
    })
  }
  for (const override of [
    { host: 'other.invalid' },
    { origin: 'https://other.invalid' },
    { origin: '' },
    { authorization: '' },
    { 'sec-fetch-site': 'cross-site' },
  ])
    assert.equal((await submit({ ...options, ...override })).status, 403)
  assert.equal((await submit(options, '/snapshot?sql=anything')).status, 404)
  assert.equal(calls, 0)
  const result = await submit(options)
  assert.equal(result.status, 200)
  assert.deepEqual(JSON.parse(result.body), { daily: [] })
  const failure = await submit(options)
  assert.equal(failure.status, 503)
  assert.doesNotMatch(failure.body, /sensitive information/)
})
