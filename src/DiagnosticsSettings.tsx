import { useState, useEffect } from 'react'
import { Activity, ChevronRight, Check } from 'lucide-react'
import {
  choice,
  showNotice,
  hasReports,
  paused,
  privacySignal,
  observe,
  choose,
  latestFailure,
  sendNames,
  type Sharing,
} from './diagnostics'
import './diagnostics.css'

function useChoice() {
  const [, refresh] = useState(0)
  useEffect(() => observe(() => refresh((n) => n + 1)), [])
  return choice()
}
export function DiagnosticsNotice() {
  useChoice()
  if (paused)
    return (
      <aside className="metricNotice" role="alert">
        Analytics paused in this tab. Browser storage could not save your choice for future visits.
      </aside>
    )
  if (!showNotice()) return null
  return (
    <aside className="metricNotice" aria-label="Usage analytics">
      <strong>Usage analytics are on</strong>
      <p>
        Leafset counts visits, actions and errors without a browser ID or document details.{' '}
        <a href="/privacy" target="_blank" rel="noreferrer">
          Privacy
        </a>
      </p>
      <div>
        <button onClick={() => void choose('off')}>Turn off analytics</button>
        <button onClick={() => void choose('analytics')}>Dismiss</button>
      </div>
    </aside>
  )
}
export function DiagnosticsLink({ open }: { open: () => void }) {
  const mode = useChoice()
  return (
    <button className="setting" onClick={open}>
      <Activity />
      <span className="fill">Diagnostics</span>
      <small>{{ off: 'Off', analytics: 'Analytics', diagnostics: 'Detailed' }[mode]}</small>
      <ChevronRight />
    </button>
  )
}
export function DiagnosticsSettings() {
  const mode = useChoice()
  const blocked = privacySignal()
  const issue = latestFailure()
  const [notice, setNotice] = useState('')
  const [reviewed, set] = useState<typeof issue>()
  const [busy, wait] = useState(false)
  async function update(next: Sharing) {
    const removing = hasReports() && next !== 'diagnostics'
    wait(true)
    set(undefined)
    const ok = await choose(next)
    wait(false)
    setNotice(
      !ok
        ? 'Could not finish updating diagnostics. Check your connection and browser storage.'
        : removing
          ? 'Stored Leafset reports for this browser were removed. Reload open tabs to stop Cloudflare Web Analytics.'
          : '',
    )
  }
  return (
    <div className="metricPanel">
      {blocked && <p>Your browser’s privacy signal has turned off analytics and diagnostics.</p>}
      {blocked && hasReports() && (
        <button className="outline" disabled={busy} onClick={() => void update('off')}>
          Remove stored reports
        </button>
      )}
      <label>
        <input
          type="checkbox"
          checked={mode !== 'off'}
          disabled={busy || blocked}
          onChange={(e) => void update(e.target.checked ? 'analytics' : 'off')}
        />
        Share usage analytics
      </label>
      <p>
        By default Leafset counts visits, actions and error categories by day, without a browser ID or
        document details. Turning this off also stops detailed diagnostics.
      </p>
      <label>
        <input
          type="checkbox"
          checked={mode === 'diagnostics'}
          disabled={busy || blocked || mode === 'off'}
          onChange={(e) => void update(e.target.checked ? 'diagnostics' : 'analytics')}
        />{' '}
        Share optional diagnostics
      </label>
      <p>
        Detailed reports add a random browser ID, device details, build times, file counts and sizes,
        plus Cloudflare Web Analytics for page performance. Text, PDFs, filenames and chats stay out of
        automatic reports.
      </p>
      {mode === 'diagnostics' && issue && (
        <section>
          <strong>Latest issue · {issue.event}</strong>
          <p>
            {issue.reason} · {issue.detail.browser} {issue.detail.major} · {issue.detail.os} ·{' '}
            {issue.detail.count} files
          </p>
          <details>
            <summary>View technical details</summary>
            <pre>{JSON.stringify(issue.detail, null, 2)}</pre>
          </details>
          {issue.files.length > 0 && (
            <>
              <p>
                For this issue only, you can send the {issue.files.length} filenames and sizes below.
                Check them for personal or confidential information first.
              </p>
              <ul>
                {issue.files.map((file, i) => (
                  <li key={i}>
                    <bdi>{file.name}</bdi> · {file.bytes.toLocaleString()} B
                  </li>
                ))}
              </ul>
              <label>
                <input
                  type="checkbox"
                  checked={reviewed === issue}
                  onChange={(e) => set(e.target.checked ? issue : undefined)}
                />{' '}
                Include these names in one report
              </label>
              <button
                className="outline"
                disabled={reviewed !== issue || busy}
                onClick={async () => {
                  if (latestFailure() !== reviewed) return
                  wait(true)
                  const ok = await sendNames()
                  wait(false)
                  set(undefined)
                  setNotice(
                    ok
                      ? 'Report sent.'
                      : 'Report could not be sent. Check your connection and try again.',
                  )
                }}
              >
                <Check />
                Send report
              </button>
            </>
          )}
        </section>
      )}
      {notice && <small role="status">{notice}</small>}
      <a href="/privacy" target="_blank" rel="noreferrer">
        Privacy and retention
      </a>
    </div>
  )
}
