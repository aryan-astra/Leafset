import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, Check, LoaderCircle } from 'lucide-react'
import { api } from './changes'
import { library } from './storage'
import type { Project } from './project'
import { Library, Modal } from './Library'
import './style.css'
import { Brand } from './brand/Brand'

const Workspace = lazy(() => import('./Workspace'))
export type Session = { status: string; sharing: boolean }
export type Account = { session: Session; connect: () => void; settings: () => void }
function Field({ moving }: { moving: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current!,
      ctx = c.getContext('2d')!
    let id = 0
    function paint() {
      const scale = Math.min(devicePixelRatio, 2)
      const w = innerWidth,
        h = innerHeight
      c.width = w * scale
      c.height = h * scale
      ctx.scale(scale, scale)
      ctx.font = '11px Consolas,monospace'
      const t =
        moving && !matchMedia('(prefers-reduced-motion:reduce)').matches ? performance.now() / 1100 : 0
      for (let x = 0; x < w; x += 11) {
        const y0 = h * (0.59 + 0.14 * Math.sin((x / w) * 6 + t) - 0.1 * Math.cos((x / w) * 4 - t))
        for (let y = 0; y < h; y += 14) {
          const wave =
            Math.sin(x * 0.013 + y * 0.024 + t) +
            Math.cos(x * 0.008 - y * 0.017 + t) +
            Math.sin((y - y0) / 42)
          const alpha = Math.min(1, Math.max(0.02, Math.abs(x / w - 0.5) * 3 - 0.34))
          const a = Math.exp(-Math.pow((y - y0) / (0.28 * h), 2)) * alpha
          if (a < 0.015) continue
          ctx.fillStyle = 'rgba(227,222,209,' + a * (moving ? 0.68 : 0.36) + ')'
          ctx.fillText('  .·:;+=x%#'[Math.floor(5 + wave * 1.6)] || '.', x, y)
        }
      }
    }
    paint()
    if (moving) id = window.setInterval(paint, 80)
    window.addEventListener('resize', paint)
    return () => {
      clearInterval(id)
      window.removeEventListener('resize', paint)
    }
  }, [moving])
  return <canvas className="ascii" aria-hidden ref={canvas} />
}
function App() {
  const [screen, set] = useState(sessionStorage.inside ? 'library' : 'welcome')
  const [projects, list] = useState<Project[]>([])
  const [active, open] = useState<Project>()
  const [dialog, show] = useState('')
  const [error, fail] = useState('')
  const [session, auth] = useState<Session>({ status: 'disconnected', sharing: false })
  const [waiting, wait] = useState(false)
  const [size, font] = useState(Number(localStorage.fontSize) || 15)
  async function reload() {
    list(await library())
  }
  useEffect(() => {
    reload().catch(() => fail('Browser storage unavailable. Please enable site data.'))
    api('session')
      .then(auth)
      .catch(() => {})
  }, [])
  function enter() {
    sessionStorage.inside = 'yes'
    set('library')
    show('')
  }
  function home() {
    sessionStorage.removeItem('inside')
    set('welcome')
  }
  async function signIn() {
    wait(true)
    show('')
    fail('')
    try {
      const state = await api('signin', {
        reconsent: session.status === 'connected' && !session.sharing,
      })
      auth(state)
      if (state.status !== 'connected')
        throw Error('The ChatGPT connection is unavailable. Continue locally to edit and compile.')
      enter()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }
  const settings = () => show('Settings')
  const account = { session, settings, connect: () => show('Connect ChatGPT') }
  const connected = session.status === 'connected'
  return (
    <div className="app" style={{ '--code-size': size + 'px' } as React.CSSProperties}>
      {active ? (
        <Suspense fallback={<div className="center">Opening…</div>}>
          <Workspace
            key={active.id}
            initial={active}
            account={account}
            back={async () => {
              await reload()
              open(undefined)
            }}
          />
        </Suspense>
      ) : screen === 'library' ? (
        <Library projects={projects} reload={reload} settings={settings} open={open} home={home} />
      ) : (
        <main className="welcome screen">
          <Field moving={waiting} />
          <Brand write />
          <div className="welcomeContent">
            <h1>Your paper, in focus.</h1>
            <p>A LaTeX workspace for papers and resumes.</p>
            <button className="pill primary" onClick={connected ? enter : account.connect}>
              {connected ? (
                <Check />
              ) : (
                <img src="/chatgpt.svg" alt="" onError={(e) => (e.currentTarget.hidden = true)} />
              )}
              Continue with ChatGPT
            </button>
            <button className="pill claude" disabled>
              <span className="claudeSymbol" aria-hidden="true" />
              Continue with Claude <small>Soon</small>
            </button>
            <button className="guest" onClick={enter}>
              Continue locally <ArrowRight />
            </button>
          </div>
          <footer className="row">
            <button onClick={() => show('Privacy')}>Privacy</button>
            <span>·</span>
            <button onClick={() => show('Terms')}>Terms</button>
          </footer>
        </main>
      )}
      {waiting && (
        <Modal title="Connecting to ChatGPT" close={() => void api('cancel')}>
          <p className="row">
            <LoaderCircle className="spin" />
            Finish signing in in your browser.
          </p>
          <button onClick={() => void api('cancel')}>Cancel sign-in</button>
        </Modal>
      )}
      {dialog && (
        <Modal title={dialog} close={() => show('')}>
          {dialog === 'Privacy' && (
            <p>
              Projects and their history stay in this browser. Clearing site data can erase them. Save a
              ZIP regularly. The compiler runs on this device. ChatGPT receives only the material you
              approve for an AI request. Your connection is protected by your Windows account. Leafset
              has no analytics or cloud project storage.
            </p>
          )}
          {dialog === 'Terms' && (
            <p>
              This is a local experimental build. Keep backup copies. Check generated content, facts,
              citations and layout before submitting your work. Your provider’s plan limits and terms
              apply when you use AI.
            </p>
          )}
          {dialog === 'Settings' && (
            <>
              <label>
                Source text size · {size}px
                <input
                  type="range"
                  min="13"
                  max="22"
                  value={size}
                  onChange={(e) => {
                    localStorage.fontSize = e.target.value
                    font(+e.target.value)
                  }}
                />
              </label>
              <h3>ChatGPT</h3>
              <p>
                {connected
                  ? session.sharing
                    ? 'Connected · Plan sharing enabled'
                    : 'Signed in without plan access'
                  : 'Working locally on this device'}
              </p>
              {!session.sharing && (
                <button className="outline" onClick={account.connect}>
                  Connect ChatGPT
                </button>
              )}
              {connected && (
                <button
                  onClick={async () => {
                    try {
                      auth(await api('disconnect'))
                      sessionStorage.removeItem('creditsOff')
                    } catch (e) {
                      fail((e as Error).message)
                    }
                  }}
                >
                  Disconnect
                </button>
              )}
              <p>Projects are saved here in this browser. Export a ZIP before clearing site data.</p>
              <a target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
                Manage ChatGPT usage ↗
              </a>
            </>
          )}
          {dialog === 'Connect ChatGPT' && (
            <>
              <p>
                Use your own eligible ChatGPT plan through this computer’s local Leafset server.
                Connecting opens OpenAI’s sign-in page. No API key is required.
              </p>
              <p>
                Windows protects the saved connection on this computer. Disconnect in Settings. You can
                review what each edit sends before sharing it.
              </p>
              <p>
                To stay within your allowance, disable additional app credit use in{' '}
                <a target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
                  ChatGPT usage settings
                </a>
                .
              </p>
              <button className="primary submit" onClick={signIn}>
                Continue with ChatGPT <ArrowRight />
              </button>
            </>
          )}
        </Modal>
      )}
      {error && (
        <Modal title="Leafset" close={() => fail('')}>
          <p role="alert">{error}</p>
          <button className="primary" onClick={() => fail('')}>
            Dismiss
          </button>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
