import { createServer } from 'node:http'
import { execFile, spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { promisify } from 'node:util'

const execute = promisify(execFile)
export const sql = {
  analytics:
    "SELECT day, event, reason, count FROM analytics_daily WHERE day BETWEEN date('now','-29 days') AND date('now') ORDER BY day DESC, count DESC, event, reason",
  feedback:
    "SELECT id, datetime(ts,'unixepoch') AS time, kind, message, email FROM feedback WHERE ts > unixepoch()-7776000 ORDER BY ts DESC, id DESC LIMIT 100",
  overview: 'SELECT overview.*, totals.enrollments FROM overview LEFT JOIN totals ON totals.id = 1',
  daily: 'SELECT * FROM daily',
  usage:
    "SELECT release, json_extract(detail, '$.browser') AS browser, " +
    "json_extract(detail,'$.os') AS os, json_extract(detail,'$.screen') AS screen, " +
    "json_extract(detail,'$.engine') AS engine, count(*) AS events, " +
    "sum(event='built') AS builds, sum(event='build') AS failures, " +
    "sum(reason!='ok') AS errors, sum(event='download') AS downloads, " +
    "sum(json_extract(detail,'$.count') > 0) AS file_events, " +
    "sum(json_extract(detail,'$.count')) AS files, " +
    "sum(json_extract(detail,'$.bytes')) AS bytes, " +
    "max(json_extract(detail,'$.largest')) AS largest " +
    "FROM events WHERE ts > unixepoch()-2592000 AND event!='report' " +
    'GROUP BY release, browser, os, screen, engine ORDER BY events DESC',
  errors:
    "SELECT event,reason,count(*) AS total,max(time) AS latest FROM issues WHERE event!='report' GROUP BY event,reason ORDER BY total DESC",
  reports:
    "SELECT id, datetime(ts,'unixepoch') AS time, release, event, reason, detail FROM events WHERE ts > unixepoch()-2592000 AND event='report' ORDER BY ts DESC, id DESC LIMIT 30",
  recent:
    "SELECT id, datetime(ts,'unixepoch') AS time, release, event, reason, detail FROM events WHERE ts > unixepoch()-2592000 AND reason!='ok' AND event!='report' ORDER BY ts DESC, id DESC LIMIT 60",
}

export async function readInsights() {
  const args = [
    'd1',
    'execute',
    'leafset-insights',
    '--remote',
    '--json',
    '--command',
    Object.values(sql).join(';\n'),
  ]
  let command = 'wrangler'
  if (process.platform === 'win32') {
    command = process.execPath
    const wrapper = process.env.PATH.split(delimiter)
      .filter(Boolean)
      .map((dir) => join(dir, 'node_modules/wrangler/bin/wrangler.js'))
      .find((file) => existsSync(file))
    if (!wrapper) throw Error('Install Wrangler on PATH.')
    args.unshift(wrapper)
  }
  const { stdout } = await execute(command, args, {
    timeout: 45000,
    maxBuffer: 12 * 1024 * 1024,
    windowsHide: true,
    env: { ...process.env, WRANGLER_WRITE_LOGS: 'false', WRANGLER_SEND_METRICS: 'false' },
  })
  const result = JSON.parse(stdout)
  if (
    result.length !== Object.keys(sql).length ||
    !result.every((r) => r.success && Array.isArray(r.results))
  )
    throw Error('Incomplete dashboard response.')
  return Object.fromEntries(Object.keys(sql).map((name, i) => [name, result[i].results]))
}

export async function dashboard(reader = readInsights) {
  const key = randomBytes(32).toString('hex')
  const html = await readFile(new URL('insights.html', import.meta.url))
  const script = html.toString().split('<script>')[1].split('</script>')[0]
  const digest = createHash('sha256').update(script.replaceAll('\r\n', '\n')).digest('base64')
  const fonts = {
    '/inter.woff2': 'inter',
    '/mono.woff2': 'jetbrains-mono',
  }
  let pending
  const server = createServer(async (req, res) => {
    const { host, origin, authorization } = req.headers
    const expected = '127.0.0.1:' + server.address().port
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; font-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'sha256-" +
        digest +
        "'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    )
    function respond(status, body, type = 'text/plain') {
      res.writeHead(status, { 'Content-Type': type })
      res.end(body)
    }
    if (
      host !== expected ||
      (origin && origin !== 'http://' + expected) ||
      (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))
    )
      return respond(403)
    try {
      if (req.method === 'GET' && req.url === '/') return respond(200, html, 'text/html; charset=utf-8')
      if (req.method === 'GET' && Object.hasOwn(fonts, req.url)) {
        const name = fonts[req.url]
        const file = new URL(
          '../node_modules/@fontsource-variable/' + name + '/files/' + name + '-latin-wght-normal.woff2',
          import.meta.url,
        )
        return respond(200, await readFile(file), 'font/woff2')
      }
      if (req.method !== 'POST' || req.url !== '/snapshot') return respond(404)
      if (
        origin !== 'http://' + expected ||
        req.headers['sec-fetch-site'] !== 'same-origin' ||
        authorization !== 'Bearer ' + key
      )
        return respond(403)
      pending ??= reader().finally(() => {
        pending = undefined
      })
      respond(200, JSON.stringify(await pending), 'application/json')
    } catch {
      respond(503, 'Could not read diagnostics. Check Wrangler access and the D1 schema, then retry.')
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/#' + key }
}

if (import.meta.main) {
  const { server, url } = await dashboard()
  const command =
    process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const browser = spawn(command, [url], { stdio: 'ignore', windowsHide: true })
  browser.on('error', () => {
    console.error('Unable to open the default browser. Check your browser settings and restart.')
    server.close()
  })
  console.log('Leafset insights is running on loopback. Keep the tab private. Press Ctrl+C to stop.')
}
