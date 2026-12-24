import { savedBackupFolder } from './backgroundBackup'
import { StoragePanel, destinationName, type Destination } from './StoragePanel'
import { Connections, useConnections, LinkStatus } from './Connections'
import { KeyRound, ChevronRight } from 'lucide-react'
import { savedRules, type Rules, type Link } from './routing'
import { RouteSettings } from './RouteSettings'
import { PortraitPicker } from './PortraitPicker'
import { PageOrbit } from './PreviewArt'
import { demo } from './mode'
import { Sky } from './Sky'
import { useState, useEffect, lazy, Suspense } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  LoaderCircle,
  Plus,
  Minus,
  RefreshCw,
  Type,
  HardDrive,
  MessagesSquare,
  LogOut,
} from 'lucide-react'
import { api } from './changes'
import { library } from './storage'
import type { Project } from './project'
import { Library, Modal } from './Library'
import './style.css'
import { Brand } from './brand/Brand'

const Workspace = lazy(() => import('./Workspace'))
export type Session = { status: string; sharing: boolean; avatarSeed?: number }
type Model = { slug: string; displayName: string }
export type Account = {
  links: Link[]
  storage: () => void
  projectSettings: (p: Project) => void
  connections: (provider?: string, current?: Project) => void
  rules: Rules
  models: Model[]
  model?: Model
  select: (slug: string) => void
  loading: boolean
  session: Session
  connect: () => void
  settings: () => void
}
// Keep navigation immediate when transitions are unavailable or motion is reduced.
function navigate(direction: 'forward' | 'back', render: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    render()
    return
  }
  document.documentElement.dataset.direction = direction
  document.startViewTransition(() => flushSync(render))
}
function App() {
  const [screen, set] = useState(
    demo ? (demo === 'welcome' ? 'welcome' : 'library') : sessionStorage.inside ? 'library' : 'welcome',
  )
  const [projects, list] = useState<Project[]>([])
  const [active, open] = useState<Project>()
  const [dialog, show] = useState('')
  const [error, fail] = useState('')
  const [session, auth] = useState<Session>({ status: 'disconnected', sharing: false })
  const [models, catalog] = useState<Model[]>([])
  const [slug, select] = useState('')
  const [reloadId, refresh] = useState(0)
  const [loading, loadingModels] = useState(false)
  const [catalogError, modelError] = useState('')
  useEffect(() => {
    catalog([])
    modelError('')
    if (!session.sharing) {
      select('')
      loadingModels(false)
      return
    }
    const controller = new AbortController()
    loadingModels(true)
    api('models', {}, controller.signal)
      .then(({ models }) => {
        if (controller.signal.aborted) return
        if (!models?.length) throw Error('This account has no available models.')
        catalog(models)
        select((old) => (models.some((m: Model) => m.slug === old) ? old : models[0].slug))
      })
      .catch((e) => {
        if (!controller.signal.aborted) modelError(e.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) loadingModels(false)
      })
    return () => controller.abort()
  }, [session, reloadId])
  const model = models.find((m) => m.slug === slug)
  const [waiting, wait] = useState(false)
  const [size, font] = useState(Number(localStorage.fontSize) || 13.5)
  function resizeFont(delta: number) {
    const next = Math.max(12, Math.min(22, size + delta))
    font(next)
    localStorage.fontSize = String(next)
  }
  async function reload() {
    list(await library())
  }
  useEffect(() => {
    const initial = async () => {
      if (import.meta.env.DEV && demo) {
        document.title = 'Leafset · Developer preview'
        const data = await (await import('./demo')).examples()
        list(data)
        if (demo === 'editor') open(data.find((p) => p.files['methods.tex']) ?? data[0])
      } else await reload()
    }
    initial().catch(() => fail('Browser storage unavailable. Please enable site data.'))
    api('session')
      .then(auth)
      .catch(() => {})
  }, [])
  function enter() {
    if (!demo) sessionStorage.inside = 'yes'
    navigate('forward', () => {
      set('library')
      show('')
    })
  }
  function home() {
    if (!demo) sessionStorage.removeItem('inside')
    navigate('back', () => set('welcome'))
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
  const [snapshot, capture] = useState<Project>()
  const [target, setTarget] = useState<Destination>()
  useEffect(() => {
    void savedBackupFolder()
      .then((folder) => {
        if (folder) setTarget((current) => current ?? { folder })
      })
      .catch(() => {})
  }, [])
  function settings() {
    capture(undefined)
    show('Settings')
  }
  const projectSettings = (p: Project) => {
    capture(p)
    show('Settings')
  }
  const storage = () => {
    capture(undefined)
    show('Storage')
  }
  const [rules, assign] = useState(savedRules)
  const [links, update] = useConnections()
  const [preferred, prefer] = useState('')
  const connections = (provider = '', current?: Project) => {
    if (current) capture(current)
    prefer(provider)
    show('AI connections')
  }
  const save = (next: Rules) => {
    assign(next)
    localStorage.leafsetRoutes = JSON.stringify(next)
  }
  const account = {
    storage,
    projectSettings,
    links,
    connections,
    rules,
    models,
    model,
    select,
    loading,
    session,
    settings,
    connect: () => show('Connect ChatGPT'),
  }
  const connected = session.status === 'connected'
  return (
    <div className="app" style={{ '--code-size': size + 'px' } as React.CSSProperties}>
      {active ? (
        <Suspense
          fallback={
            <div className="center opening" role="status">
              <PageOrbit />
              Opening project…
            </div>
          }
        >
          <Workspace
            key={active.id}
            initial={active}
            account={account}
            back={async () => {
              await reload()
              navigate('back', () => open(undefined))
            }}
          />
        </Suspense>
      ) : screen === 'library' ? (
        <Library
          projects={projects}
          reload={reload}
          account={account}
          open={(p) => navigate('forward', () => open(p))}
          home={home}
        />
      ) : (
        <main className="welcome screen">
          <Sky />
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
              {demo ? 'Open developer preview' : 'Continue with ChatGPT'}
            </button>
            <button className="pill claude" onClick={() => connections('Claude')}>
              <span className="claudeSymbol" aria-hidden="true" />
              Use Claude API key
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
        <Modal
          key={dialog}
          title={dialog}
          close={() => {
            show('')
            capture(undefined)
          }}
        >
          {dialog === 'Storage' && (
            <StoragePanel
              projects={
                snapshot ? [snapshot, ...projects.filter((p) => p.id !== snapshot.id)] : projects
              }
              selected={active?.id}
              target={target}
              setTarget={setTarget}
              reload={reload}
            />
          )}
          {dialog === 'AI connections' && (
            <Connections
              links={links}
              update={update}
              rules={rules}
              save={save}
              initial={preferred}
              proceed={() => {
                if (screen === 'welcome') enter()
                else show('Settings')
              }}
            />
          )}
          {dialog === 'Privacy' && (
            <p>
              This browser stores your projects. Export a ZIP before clearing site data. Compilation
              stays on this device. Your chosen model provider receives only the request you approve.
              Searching a catalog sends your query to that service. Pairing shares one file and its
              comments with connected editors. Saving a copy shares project files with the destination
              you choose.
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
            <div className="preferences">
              <PortraitPicker key={session.avatarSeed ?? session.status} session={session} />
              <div className="setting">
                <Type />
                <span className="fill">Text size</span>
                <div className="stepper">
                  <button
                    title="Smaller text"
                    aria-label="Smaller text"
                    disabled={size <= 12}
                    onClick={() => resizeFont(-0.5)}
                  >
                    <Minus />
                  </button>
                  <output>{size} px</output>
                  <button
                    title="Larger text"
                    aria-label="Larger text"
                    disabled={size >= 22}
                    onClick={() => resizeFont(0.5)}
                  >
                    <Plus />
                  </button>
                </div>
              </div>
              <button className="setting" onClick={() => show('Storage')}>
                <HardDrive />
                <span className="fill">Storage</span>
                <small>{target ? destinationName(target) : 'This browser'}</small>
                <ChevronRight />
              </button>
              <button className="setting" onClick={() => connections()}>
                <KeyRound />
                <span className="fill">AI connections</span>
                <LinkStatus links={links} />
                <ChevronRight />
              </button>
              <RouteSettings rules={rules} save={save} links={links} />
              <div className="providerSettings">
                <div className="setting">
                  <MessagesSquare />
                  <span className="fill">ChatGPT</span>
                  <small className={'statusBadge' + (!demo && session.sharing ? ' online' : '')}>
                    {demo
                      ? 'Simulated'
                      : session.sharing
                        ? 'Connected'
                        : connected
                          ? 'Plan access off'
                          : 'Offline'}
                  </small>
                </div>
                {session.sharing ? (
                  <>
                    <div className="row">
                      <select
                        className="fill"
                        aria-label="ChatGPT model"
                        value={slug}
                        disabled={!models.length}
                        onChange={(e) => select(e.target.value)}
                      >
                        {!models.length && (
                          <option>{loading ? 'Loading models…' : 'Models unavailable'}</option>
                        )}
                        {models.map((m) => (
                          <option key={m.slug} value={m.slug}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>
                      <button
                        title="Refresh models"
                        aria-label="Refresh models"
                        disabled={loading}
                        onClick={() => refresh((n) => n + 1)}
                      >
                        <RefreshCw className={loading ? 'spin' : ''} />
                      </button>
                    </div>
                    {catalogError && <small role="alert">{catalogError}</small>}
                  </>
                ) : (
                  <button className="outline" onClick={account.connect}>
                    Connect ChatGPT
                  </button>
                )}
                {demo ? (
                  <small>Preview requests stay on this device.</small>
                ) : (
                  connected && (
                    <div className="row">
                      <a target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
                        Manage usage <ArrowUpRight />
                      </a>
                      <span className="fill" />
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
                        <LogOut />
                        Disconnect
                      </button>
                    </div>
                  )
                )}
              </div>
            </div>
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
