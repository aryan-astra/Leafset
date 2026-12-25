import { useState, type SubmitEvent } from 'react'
import { Bug, Check, LoaderCircle, Mail, MessageSquare, Send } from 'lucide-react'
import { Modal } from './Library'
import { hosted } from './hosted'
import { demo } from './mode'
import './feedback.css'

const topics = [
  { kind: 'feedback', label: 'Feedback', icon: MessageSquare, hint: 'What would make Leafset better?' },
  { kind: 'bug', label: 'Bug report', icon: Bug, hint: 'What did you try? What happened instead?' },
  { kind: 'contact', label: 'Contact', icon: Mail, hint: 'What would you like to ask?' },
] as const

// Keep the draft and any pending request in this tab when the dialog closes.
export function Feedback({ open, close }: { open: boolean; close: () => void }) {
  const [topic, choose] = useState<(typeof topics)[number]>(topics[0])
  const [message, write] = useState('')
  const [email, replyTo] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [sent, confirm] = useState(false)
  if (!open) return null

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || demo || !message.trim()) return
    if (!navigator.onLine) return warn('You’re offline. Reconnect and try again.')
    wait(true)
    warn('')
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        mode: 'same-origin',
        // Only the local server needs its loopback session cookie.
        credentials: hosted ? 'omit' : 'same-origin',
        redirect: 'error',
        referrerPolicy: 'origin',
        headers: { 'Content-Type': 'application/json', 'x-leafset': 'feedback' },
        body: JSON.stringify({
          kind: topic.kind,
          message: message.trim(),
          email: email.trim() || undefined,
        }),
        signal: AbortSignal.timeout(20000),
      })
      if (response.status === 429) return warn('Too many messages. Please try again later.')
      if (response.status === 400) return warn('Check your message and reply email, then try again.')
      if (!response.ok || (await response.json())?.ok !== true)
        return warn('Leafset couldn’t confirm delivery. Please try again later.')
      write('')
      replyTo('')
      confirm(true)
    } catch {
      warn('Couldn’t confirm delivery. Check your connection and try again.')
    } finally {
      wait(false)
    }
  }

  return (
    <Modal
      title="Feedback"
      close={() => {
        confirm(false)
        close()
      }}
    >
      <form
        className="feedbackForm"
        onSubmit={send}
        onChange={() => {
          confirm(false)
          warn('')
        }}
      >
        <fieldset disabled={busy} aria-label="Message type">
          {topics.map((item) => (
            <label key={item.kind}>
              <input
                type="radio"
                name="kind"
                value={item.kind}
                checked={item === topic}
                onChange={() => choose(item)}
              />
              <item.icon aria-hidden="true" />
              {item.label}
            </label>
          ))}
        </fieldset>
        <label>
          <span className="row">
            <span className="fill">Message</span>
            <small aria-hidden="true">{message.length} / 3000</small>
          </span>
          <textarea
            placeholder={topic.hint}
            rows={4}
            required
            maxLength={3000}
            readOnly={busy}
            value={message}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <label>
          Reply email (optional)
          <input
            type="email"
            autoComplete="off"
            placeholder="Where can I reply?"
            maxLength={254}
            readOnly={busy}
            value={email}
            onChange={(e) => replyTo(e.target.value)}
          />
        </label>
        <p>
          {demo
            ? 'Sending is off in the developer preview.'
            : 'Your message goes to Leafset’s maker. No project files or logs are attached.'}
        </p>
        {error && <small role="alert">{error}</small>}
        {sent && (
          <div role="status" className="row">
            <Check /> Message sent. Thank you!
          </div>
        )}
        <button type="submit" className="primary" disabled={busy || !!demo || !message.trim()}>
          {busy ? <LoaderCircle className="spin" /> : <Send />}
          {busy ? 'Sending…' : 'Send to Leafset'}
        </button>
      </form>
    </Modal>
  )
}
