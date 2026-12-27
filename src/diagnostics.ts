import { android, hosted as browserConnections } from './hosted.ts'

import type { Project } from './project.ts'
import type { Area, FileInfo, Metrics, Reason } from './metrics.ts'

const hosted = browserConnections && !android
const preference = 'leafset-insights-v1'
const change = 'leafset-insights-change'
let current: Project | undefined
let last: { event: Area; reason: Reason; detail: Metrics; files: FileInfo[] } | undefined
let started = false
let visited = false
export let paused = false
let beacon = false
let heartbeat: number | undefined
const recent = new Map<string, number>()
const requests = new Set<Promise<boolean>>()

export type Sharing = 'off' | 'analytics' | 'diagnostics'

export function privacySignal() {
  return (
    navigator.doNotTrack === '1' ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  )
}
function saved() {
  if (!hosted) return 'off'
  try {
    return localStorage.getItem(preference)
  } catch {
    return 'off'
  }
}
function identifier(value: string | null) {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(value)
    ? value
    : undefined
}
export function choice(): Sharing {
  if (!hosted || paused || privacySignal()) return 'off'
  const value = saved()
  if (value === null || value === 'analytics') return 'analytics'
  return identifier(value) ? 'diagnostics' : 'off'
}
export function showNotice() {
  return choice() === 'analytics' && saved() === null
}
export function hasReports() {
  return !!identifier(saved())
}
export function observe(fn: () => void) {
  window.addEventListener(change, fn)
  return () => window.removeEventListener(change, fn)
}
export function watchProject(project?: Project) {
  if (hosted) current = project
}
export function latestFailure() {
  return last
}
export function reasonFor(e: unknown): Reason {
  const message = e instanceof Error ? e.name + ' ' + e.message : typeof e === 'string' ? e : ''
  if (/quota|disk full/i.test(message)) return 'quota'
  if (/abort|timed? ?out|timeout/i.test(message)) return 'timeout'
  if (/denied|notallowed|securityerror|permission|blocked/i.test(message)) return 'blocked'
  if (/another tab|changed during|conflict|changed in/i.test(message)) return 'conflict'
  if (/memory|allocation|array buffer/i.test(message)) return 'memory'
  if (/file .+not found|can't find file|enoent/i.test(message)) return 'missing-file'
  if (
    /undefined control|latex error|missing \$|emergency stop|syntaxerror|runaway argument/i.test(message)
  )
    return 'syntax'
  if (/citation|biber|bibtex/i.test(message)) return 'citation'
  if (/font/i.test(message)) return 'font'
  if (/package/i.test(message)) return 'package'
  if (/wasm|webassembly/i.test(message)) return 'wasm'
  if (/no pdf/i.test(message)) return 'no-pdf'
  if (/unsupported|not supported/i.test(message)) return 'unsupported'
  if (/invalid|corrupt|malformed/i.test(message)) return 'invalid'
  if (/disconnect|peer closed/i.test(message)) return 'disconnected'
  if (/network|fetch|load failed/i.test(message))
    return globalThis.navigator?.onLine === false ? 'offline' : 'network'
  if (e instanceof TypeError) return 'type'
  if (e instanceof RangeError) return 'range'
  return 'unknown'
}

function measure(p?: Project) {
  let count = 0,
    bytes = 0,
    largest = 0
  const files: FileInfo[] = []
  const encoder = new TextEncoder()
  for (const [path, data] of Object.entries(p?.files ?? {})) {
    count++
    const size = typeof data === 'string' ? encoder.encode(data).length : data.byteLength
    bytes += size
    largest = Math.max(largest, size)
    const name = path.split('/').pop()!
    if (
      files.length < 24 &&
      name.length <= 160 &&
      !/^[.]|[\u0000-\u001f\\\u202a-\u202e\u2066-\u2069]/.test(name)
    )
      files.push({ name, bytes: size })
  }
  return { count, bytes, largest, files }
}
function device(): Omit<Metrics, 'engine' | 'count' | 'bytes' | 'largest' | 'ms' | 'line' | 'column'> {
  const ua = navigator.userAgent
  const match =
    ua.match(/(?:Edg(?:A|iOS)?|OPR|Firefox|FxiOS)\/(\d+)/) || ua.match(/(?:Chrome|CriOS|Version)\/(\d+)/)
  const browser = match?.[0] || ''
  const os =
    /iPhone|iPod|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
      ? 'iOS'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Mac OS/.test(ua)
              ? 'macOS'
              : /Linux/.test(ua)
                ? 'Linux'
                : 'Other'
  return {
    browser: /Edg/.test(browser)
      ? 'Edge'
      : /OPR/.test(browser)
        ? 'Opera'
        : /Firefox|FxiOS/.test(browser)
          ? 'Firefox'
          : /Chrome|CriOS/.test(browser)
            ? 'Chrome'
            : /Version/.test(browser)
              ? 'Safari'
              : 'Other',
    major: Number(match?.[1] || 0),
    os,
    screen: innerWidth < 600 ? 'phone' : innerWidth < 1024 ? 'tablet' : 'desktop',
    width: Math.round(innerWidth / 80) * 80,
    height: Math.round(innerHeight / 80) * 80,
    online: navigator.onLine,
    cores: Math.min(64, navigator.hardwareConcurrency || 0),
    memory: Math.round((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 0),
  }
}
async function send(event: Area | 'forget', id?: string, reason?: Reason, detail?: Metrics) {
  try {
    const result = await fetch('/api/insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, event, reason, detail }),
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      signal: AbortSignal.timeout(8000),
    })
    return result.status === 204
  } catch {
    return false
  }
}
function publish(event: Area, reason: Reason, detail: Metrics) {
  const id = identifier(saved())
  if (!id || privacySignal()) return false
  const request = send(event, id, reason, detail)
  requests.add(request)
  void request.finally(() => requests.delete(request))
  return request
}
export function record(event: Area, error?: unknown, ms = 0, project = current, line = 0, column = 0) {
  const mode = choice()
  if (mode === 'off') return
  try {
    const reason = error === undefined ? 'ok' : reasonFor(error)
    if (reason !== 'ok') {
      const key = event + '-' + reason
      const now = Date.now()
      if (now - (recent.get(key) || 0) < 15000) return
      recent.set(key, now)
    }
    if (mode === 'analytics') {
      if (event !== 'active' && event !== 'report') void send(event, undefined, reason)
      return
    }
    const { files, ...summary } = measure(event === 'active' ? undefined : project)
    const detail: Metrics = {
      ...device(),
      ...summary,
      engine: project?.engine || 'none',
      ms: Math.max(0, Math.min(3600000, Math.round(ms))),
      line,
      column,
    }
    if (reason !== 'ok') {
      last = { event, reason, detail, files }
      window.dispatchEvent(new Event(change))
    }
    void publish(event, reason, detail)
  } catch {
    /* Reporting must never interrupt the editor. */
  }
}
export async function sendNames() {
  if (choice() !== 'diagnostics' || !last?.files.length) return false
  const result = await publish('report', last.reason, { ...last.detail, files: last.files })
  if (result) last = undefined
  return result
}
function sync() {
  const mode = choice()
  if (mode !== 'diagnostics') stop()
  if (mode === 'off') return
  if (!visited) {
    visited = true
    record('visit', undefined, performance.now())
  } else if (mode === 'diagnostics' && heartbeat === undefined) {
    record('active')
  }
  if (mode !== 'diagnostics' || heartbeat !== undefined) return
  heartbeat = window.setInterval(() => {
    if (!document.hidden) record('active')
  }, 120000)
  const token = import.meta.env?.VITE_LEAFSET_RUM
  if (
    !beacon &&
    token &&
    location.hostname === 'leafset.pages.dev' &&
    !location.search &&
    !location.hash
  ) {
    beacon = true
    const script = document.createElement('script')
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js'
    script.setAttribute('data-cf-beacon', JSON.stringify({ token, spa: false }))
    script.referrerPolicy = 'no-referrer'
    script.defer = true
    document.head.appendChild(script)
  }
}
function stop() {
  clearInterval(heartbeat)
  heartbeat = undefined
  recent.clear()
  last = undefined
}
export async function choose(mode: Sharing) {
  if (!hosted || (mode !== 'off' && privacySignal())) return false
  const old = identifier(saved())
  try {
    if (mode === 'diagnostics') {
      // Keep an outstanding erasure request until the server confirms it.
      if (!old && !(await erase())) return false
      if (!old) localStorage.setItem(preference, crypto.randomUUID())
    } else {
      localStorage.setItem(preference, mode)
      if (old) localStorage.setItem(preference + '-delete', old)
    }
    paused = false
    sync()
    window.dispatchEvent(new Event(change))
    if (old && mode !== 'diagnostics') return erase()
    return true
  } catch {
    // A full or blocked store must not keep reporting after an opt-out.
    if (mode !== 'diagnostics') {
      paused = true
      stop()
      window.dispatchEvent(new Event(change))
    }
    return false
  }
}
export async function erase() {
  try {
    const id = identifier(localStorage.getItem(preference + '-delete'))
    if (!id) return true
    await Promise.allSettled([...requests])
    if (!(await send('forget', id))) return false
    if (localStorage.getItem(preference + '-delete') === id)
      localStorage.removeItem(preference + '-delete')
    return true
  } catch {
    return false
  }
}
export function install() {
  if (!hosted || started) return
  started = true
  window.addEventListener(
    'error',
    (event: Event) => {
      if (event instanceof ErrorEvent) {
        const internal = event.filename.startsWith(location.origin + '/assets/')
        record(
          'application',
          event.error ?? event.message,
          0,
          current,
          internal ? event.lineno : 0,
          internal ? event.colno : 0,
        )
      } else if (event.target instanceof HTMLLinkElement || event.target instanceof HTMLScriptElement) {
        if (event.target instanceof HTMLScriptElement && event.target.hasAttribute('data-cf-beacon'))
          return
        record('asset', 'load failed')
      }
    },
    true,
  )
  window.addEventListener('unhandledrejection', (e) => record('application', e.reason ?? 'unknown'))
  window.addEventListener('storage', (e) => {
    if (e.key === preference || e.key === null) {
      sync()
      window.dispatchEvent(new Event(change))
    }
  })
  window.addEventListener('online', () => void erase())
  void erase()
  sync()
}
install()
