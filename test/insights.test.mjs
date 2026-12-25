import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { valid, onRequest } from '../functions/api/insights.js'

const sample = {
  id: crypto.randomUUID(),
  event: 'build',
  reason: 'missing-file',
  detail: {
    browser: 'Chrome',
    major: 131,
    os: 'Windows',
    screen: 'desktop',
    width: 1440,
    height: 960,
    cores: 8,
    memory: 8,
    online: true,
    engine: 'pdfLaTeX',
    count: 1,
    bytes: 500,
    largest: 500,
    ms: 430,
    line: 20,
    column: 0,
  },
}
test('Reject arbitrary strings, unreviewed names, paths, unsafe numbers and incorrect origins', async () => {
  for (const extra of [
    { filename: 'private.tex' },
    { stack: 'test' },
    { files: [] },
    { engine: 'unknown' },
    { bytes: -1 },
    { ms: 0.19 },
  ])
    assert.equal(valid({ ...sample, detail: { ...sample.detail, ...extra } }), false)
  for (const name of ['.env', 'a/b', 'a\\b', 'a\n', 'a\u202e'])
    assert.equal(
      valid({ ...sample, event: 'report', detail: { ...sample.detail, files: [{ name, bytes: 1 }] } }),
      false,
    )
  assert.equal(valid({ ...sample, text: 'private' }), false)
  assert.equal(valid({ ...sample, reason: 'ok' }), false)
  assert.equal((await onRequest({ request: new Request('https://example.com') })).status, 405)
  assert.equal(
    (await onRequest({ request: new Request('https://example.com', { method: 'POST' }) })).status,
    403,
  )
})
function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../scripts/insights.sql', import.meta.url), 'utf8'))
  const prepare = (sql, ...params) => ({
    bind: (...args) => prepare(sql, ...args),
    run: () => ({ meta: db.prepare(sql).run(...params) }),
  })
  const send = async (data, headers = {}) =>
    (
      await onRequest({
        env: {
          INSIGHTS: { prepare, batch: async (items) => items.map((i) => i.run()) },
          CF_PAGES_COMMIT_SHA: 'a'.repeat(40),
        },
        request: new Request('https://example.com/api/insights', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://example.com',
            'sec-fetch-site': 'same-origin',
            ...headers,
          },
          body: JSON.stringify(data),
        }),
      })
    ).status
  return { db, send }
}
test('Default analytics only increment daily category counters and honor privacy signals', async (t) => {
  const { db, send } = fixture(t)
  const visit = { event: 'visit', reason: 'ok' }
  for (const invalid of [
    { ...visit, id: sample.id },
    { ...visit, detail: sample.detail },
    { ...visit, path: 'private.tex' },
    { ...visit, event: 'active' },
    { ...visit, event: 'forget' },
    { event: 'report', reason: 'syntax' },
    { event: 'build', reason: 'ok' },
    { event: 'application', reason: 'private' },
    { event: 'private', reason: 'syntax' },
  ])
    assert.equal(await send(invalid), 400)
  for (const headers of [{ 'sec-gpc': '1' }, { dnt: '1' }]) {
    assert.equal(await send(visit, headers), 204)
    assert.equal(await send(sample, headers), 204)
  }
  assert.equal(await send(visit), 204)
  assert.equal(await send(visit), 204)
  assert.equal(await send({ event: 'build', reason: 'syntax' }), 204)
  assert.deepEqual(
    db
      .prepare("SELECT * FROM analytics_daily WHERE day=date('now') ORDER BY event")
      .all()
      .map(({ day, ...row }) => row),
    [
      { event: 'build', reason: 'syntax', count: 1 },
      { ...visit, count: 2 },
    ],
  )
  assert.equal(db.prepare('SELECT * FROM visitors').get(), undefined)
  assert.equal(db.prepare('SELECT * FROM events').get(), undefined)
  assert.equal(db.prepare('SELECT visits FROM totals').get().visits, 0)
})
test('Reports stay private, count browsers once, throttle bursts and delete on request', async (t) => {
  const { db, send } = fixture(t)
  const time = 'unixepoch()-2600000'
  db.exec(
    `INSERT INTO visitors VALUES('old',${time},${time}); INSERT INTO events(ts,visitor,event,reason,release,detail) VALUES (${time},'old','build','unknown','test','{}');`,
  )
  assert.equal(await send({ ...sample, extra: 'a'.repeat(14000) }), 400)
  assert.equal(await send(sample), 204)
  assert.equal(await send({ ...sample, event: 'active', reason: 'ok' }), 204)
  assert.equal(await send({ ...sample, event: 'built', reason: 'ok' }), 204)
  assert.equal(
    await send({
      ...sample,
      event: 'report',
      detail: { ...sample.detail, files: [{ name: 'sample.tex', bytes: 1 }] },
    }),
    204,
  )
  const one = (table) => db.prepare('SELECT * FROM ' + table).get()
  assert.equal(one('overview').active_5m, 1)
  assert.equal(one('daily').builds, 1)
  assert.equal(one('daily').errors, 2)
  assert.equal(one('issues').release, 'aaaaaaaaaa')
  assert.notEqual(one('visitors').id, sample.id)
  for (let i = 3; i < 24; i++) assert.equal(await send(sample), 204)
  assert.equal(await send(sample), 429)
  assert.equal(await send({ event: 'forget', id: sample.id }, { 'sec-gpc': '1' }), 204)
  assert.equal(one('events'), undefined)
  assert.equal(one('visitors'), undefined)
  assert.equal(one('totals').enrollments, 2)
  assert.equal(one('totals').builds, 1)
  assert.equal(one('analytics_daily'), undefined)
})
