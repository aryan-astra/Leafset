import { useId } from 'react'
import { createPortal } from 'react-dom'
import './tokens.css'

import type { Usage } from './usage'

const format = (n: number) => n.toLocaleString()
function percentage(n: number) {
  if (n > 0 && n < 0.1) return '<0.1%'
  if (n < 100 && n > 99.9) return '>99.9%'
  return Number(n.toFixed(1)) + '%'
}

export default function TokenUsage({ usage }: { usage: Usage }) {
  const id = useId()
  const { last, model, total, reported, calls } = usage
  const { input, output, contextWindow, inputLimit, contextUsed } = last ?? {}
  const used = contextWindow ? (contextUsed ?? last?.total) : input
  const capacity = contextWindow ?? inputLimit
  const fraction = capacity && used !== undefined ? (used / capacity) * 100 : undefined
  const metric = contextWindow ? 'Context' : 'Input limit'
  const rows: [string, number | undefined][] = [
    ['Input', input],
    ['Cache read', last?.cached],
    ['Cache write', last?.cacheWrite],
    ['Output', output],
    ['Reasoning', last?.reasoning],
    ['Total', last?.total],
  ]
  const split = input !== undefined || output !== undefined
  return (
    <>
      <button
        type="button"
        aria-label="Token usage"
        aria-describedby={id + '-summary'}
        title={'Last request · ' + model + ' · See token details'}
        className="tokenButton"
        popoverTarget={id}
      >
        <span id={id + '-summary'} className="tokenSummary">
          {input !== undefined && (
            <span>
              <span>Input</span>
              {format(input)}
            </span>
          )}
          {output !== undefined && (
            <span>
              <span>Output</span>
              {format(output)}
            </span>
          )}
          {!split && <span>{last?.total !== undefined ? format(last.total) + ' tokens' : 'Usage'}</span>}
          {fraction !== undefined && (
            <span className="contextLabel">
              <span>{contextWindow ? 'Context' : 'Input limit'}</span> {percentage(fraction)}
            </span>
          )}
        </span>
      </button>
      {createPortal(
        <div
          popover="auto"
          id={id}
          role="group"
          aria-label="Token details"
          className="modelPopover tokenPanel"
        >
          <div className="tokenTitle">Last request</div>
          <div className="tokenModel">{model}</div>
          {last ? (
            <dl>
              {rows.map(([title, value]) =>
                value === undefined ? null : (
                  <div
                    key={title}
                    className={
                      ['Cache read', 'Cache write', 'Reasoning'].includes(title) ? 'subset' : ''
                    }
                  >
                    <dt>{title}</dt>
                    <dd>{format(value)}</dd>
                  </div>
                ),
              )}
            </dl>
          ) : (
            <p>This connection didn’t report token counts for the last request.</p>
          )}
          {fraction !== undefined && used !== undefined && capacity ? (
            <section>
              <div>
                <span>
                  {metric} · {percentage(fraction)}
                </span>
                <span>
                  {format(used)} / {format(capacity)}
                </span>
              </div>
              <meter aria-label={metric} value={Math.min(used, capacity)} max={capacity} />
            </section>
          ) : (
            last && (
              <p>
                {capacity
                  ? metric + ' capacity · ' + format(capacity)
                  : 'The model did not report a context limit.'}
              </p>
            )
          )}
          {reported > 0 && (
            <div className="threadSum">
              <div>
                <span>This conversation</span>
                <b>{format(total)} tokens</b>
              </div>
              <small>
                {reported === calls
                  ? calls + ' ' + (calls === 1 ? 'request' : 'requests')
                  : 'Totals available for ' + reported + ' of ' + calls + ' requests'}
                .
              </small>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  )
}
