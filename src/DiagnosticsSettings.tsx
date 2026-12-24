import { useState, useEffect } from 'react'
import { Activity, ChevronRight, Check } from 'lucide-react'
import { choice, enabled, observe, choose, latestFailure, sendNames } from './diagnostics'
import './diagnostics.css'

function useChoice() {
  const [, refresh] = useState(0)
  useEffect(() => observe(() => refresh((n) => n + 1)), [])
  return enabled()
}
export function DiagnosticsNotice() {
  useChoice()
  const [hidden, hide] = useState(false)
  if (
    hidden ||
    choice() ||
    navigator.doNotTrack === '1' ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl
  )
    return null
  return (
    <aside className="metricNotice" aria-label="Optional diagnostics">
      <strong>Help improve Leafset</strong>
      <p>
        Share usage, device and error data, including file counts and sizes. Names and contents stay
        private.{' '}
        <a href="/privacy" target="_blank" rel="noreferrer">
          Privacy
        </a>
      </p>
      <div>
        <button
          onClick={() => {
            hide(true)
            void choose(false)
          }}
        >
          No thanks
        </button>
        <button
          onClick={() => {
            hide(true)
            void choose(true)
          }}
        >
          Allow diagnostics
        </button>
      </div>
    </aside>
  )
}
export function DiagnosticsLink({ open }: { open: () => void }) {
  const on = useChoice()
  return (
    <button className="setting" onClick={open}>
      <Activity />
      <span className="fill">Diagnostics</span>
      <small>{on ? 'On' : 'Off'}</small>
      <ChevronRight />
    </button>
  )
}
export function DiagnosticsSettings() {
  const on = useChoice()
  const issue = latestFailure()
  const [notice, setNotice] = useState('')
  const [reviewed, set] = useState<typeof issue>()
  const [busy, wait] = useState(false)
  return (
    <div className="metricPanel">
      <p>
        Share browser and device details, page performance, usage and error categories. This includes
        build times, file counts and sizes. Your text, PDF, filenames and chat stay out of automatic
        reports.
      </p>
      <label>
        <input
          type="checkbox"
          checked={on}
          disabled={busy}
          onChange={async (e) => {
            const allow = e.target.checked
            wait(true)
            set(undefined)
            const ok = await choose(allow)
            wait(false)
            setNotice(
              !ok
                ? 'Could not finish updating diagnostics. Check your connection and browser storage.'
                : allow
                  ? 'Diagnostics are on.'
                  : 'Diagnostics are off. Stored Leafset reports for this browser were removed. Reload for the change to take effect in Cloudflare Web Analytics.',
            )
          }}
        />{' '}
        Share optional diagnostics
      </label>
      {on && issue && (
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
