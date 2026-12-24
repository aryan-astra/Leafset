import { useState } from 'react'
import { hosted } from './hosted'
import { ArrowUpRight, Copy, Check, Paperclip, Route as Icon } from 'lucide-react'
import {
  apps,
  connectionLabel,
  linkModelName,
  type Rules,
  type Task,
  type App,
  type Link,
  type Model,
} from './routing'
export function RouteSettings({
  rules,
  save,
  links,
  chatgpt,
}: {
  links: Link[]
  rules: Rules
  save: (next: Rules) => void
  chatgpt?: Model
}) {
  return (
    <details className="ruleSet">
      <summary>
        <Icon />
        AI routing
      </summary>
      <div>
        {(['Chat', 'Edit', 'Illustration'] as Task[]).map((task) => (
          <label key={task}>
            {task === 'Chat' ? 'Questions' : task === 'Edit' ? 'Source edits' : 'Images'}
            <select
              value={rules[task]}
              aria-label={task + ' route'}
              onChange={(e) => save({ ...rules, [task]: e.target.value })}
            >
              {task !== 'Illustration' && (
                <>
                  {!hosted && (
                    <>
                      <option value="Connected">ChatGPT · {chatgpt?.displayName ?? 'your plan'}</option>
                      {links
                        .filter((l) => l.model && connectionLabel(l) === 'Connected')
                        .map((l) => (
                          <option key={l.provider} value={'Key:' + l.provider}>
                            {l.provider} · {linkModelName(l)}
                          </option>
                        ))}
                      {rules[task].startsWith('Key:') &&
                        !links.some(
                          (l) =>
                            l.model &&
                            'Key:' + l.provider === rules[task] &&
                            connectionLabel(l) === 'Connected',
                        ) && (
                          <option value={rules[task]}>{rules[task].slice(4)} · check connection</option>
                        )}
                    </>
                  )}
                  <option value="Browser">On this device</option>
                </>
              )}
              {Object.keys(apps)
                .filter(
                  (name) => task !== 'Illustration' || ['ChatGPT', 'Gemini', 'Grok'].includes(name),
                )
                .map((name) => (
                  <option key={name} value={name}>
                    {name} · copy prompt
                  </option>
                ))}
            </select>
          </label>
        ))}
        <small>
          {!hosted && 'Add an API account or local server under AI connections. '}
          On this device requires an installed browser model. Copy prompt lets you review the request and
          paste it into the selected app yourself.
        </small>
      </div>
    </details>
  )
}
export function Handoff({
  app,
  prompt,
  image,
  chat,
  submit,
  attach,
}: {
  app: App
  prompt: string
  image: boolean
  chat: boolean
  submit: (text: string) => void
  attach: () => void
}) {
  const [value, set] = useState(''),
    [copied, mark] = useState(false),
    [error, warn] = useState('')
  return (
    <div className="handoff">
      <p>
        {image
          ? 'Only your image description is included. You can add the saved image to your project.'
          : 'Review the text before copying. Paste it in ' +
            app +
            ' using your own account. Its usage limits apply.'}
      </p>
      <textarea
        rows={5}
        aria-label="Outgoing prompt"
        readOnly
        value={prompt}
        onFocus={(e) => e.target.select()}
      />
      <div className="row">
        <button
          className="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(prompt)
              mark(true)
            } catch {
              warn('Select the prompt and copy it manually.')
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : 'Copy prompt'}
        </button>
        <a href={apps[app]} target="_blank" rel="noreferrer">
          Open {app}
          <ArrowUpRight />
        </a>
      </div>
      {image ? (
        <button className="primary" onClick={attach}>
          <Paperclip />
          Add image file
        </button>
      ) : (
        <>
          <label>
            {chat ? 'Paste the answer' : 'Paste the JSON edit'}
            <textarea maxLength={180000} rows={4} value={value} onChange={(e) => set(e.target.value)} />
          </label>
          <button
            className="primary"
            disabled={!value.trim()}
            onClick={() => {
              try {
                submit(value.trim())
              } catch (e) {
                warn((e as Error).message)
              }
            }}
          >
            {chat ? 'Add to chat' : 'Check proposed edits'}
          </button>
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
