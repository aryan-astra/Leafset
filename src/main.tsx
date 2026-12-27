import { DiagnosticsSettings, DiagnosticsLink } from './DiagnosticsSettings'
import { Feedback } from './Feedback'
import { record } from './diagnostics'
import { Hanami } from './Hanami'
import { pauseConnection, savedBackupFolder } from './backgroundBackup'
import { StoragePanel, destinationName, type Destination } from './StoragePanel'
import { Connections, useConnections, LinkStatus } from './Connections'
import { KeyRound, ChevronRight } from 'lucide-react'
import {
  connectionLabel,
  savedRules,
  selectLinkModel,
  type Rules,
  type Route,
  type Task,
  type Link,
  type Model,
} from './routing'
import { RouteSettings } from './RouteSettings'
import { ChatGPTModelSelect, EffortPicker } from './ModelPicker'
import { useChatGPTModels } from './useChatGPTModels'
import { PortraitPicker } from './PortraitPicker'
import { PageOrbit } from './PreviewArt'
import { demo } from './mode'
import { android, appPlatform, hosted } from './hosted'
import { disconnectDevice, localOrigin, planChannel, purposes, type Purpose } from './device'
import { DeviceLink, useDevice } from './DeviceLink'
import { DeviceWindow } from './DeviceWindow'
import chatgptIcon from './brand/chatgpt.svg'
import { apps } from './routing'
import { Sky } from './Sky'
import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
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
  MessageSquarePlus,
  MessagesSquare,
  LogOut,
} from 'lucide-react'
import { api } from './changes'
import { projectSummaries } from './storage'
import { projectSummary, type ProjectSummary } from './librarySchema'
import { scope, libraryName } from './libraryProfile'
import { useDeviceSync } from './deviceSync'
import {
  connectionOptions,
  claudeSession,
  signInClaude,
  signOutClaude,
  type ClaudeIdentity,
} from './cloudDrive'
import type { Project } from './project'
import { Library, Modal } from './Library'
import './style.css'
import { ThemePicker } from './ThemePicker'
import { WelcomeLinks, Policies } from './Support'

const Workspace = lazy(() => import('./Workspace'))
export type Session = {
  status: string
  sharing: boolean
  avatarSeed?: number
  identity?: { name?: string; email?: string }
}
export type Account = {
  links: Link[]
  storage: () => void
  projectSettings: (p: Project) => void
  connections: (provider?: string, current?: Project, tool?: boolean) => void
  rules: Rules
  setRoute: (task: Task, route: Route) => void
  selectKeyModel: (credential: string, model: string, effort?: string) => void
  models: Model[]
  model?: Model
  effort?: string
  select: (slug: string) => void
  selectChatGPTEffort: (effort?: string) => void
  loading: boolean
  catalogError: string
  session: Session
  displayProfile: Session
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
  const [projects, list] = useState<ProjectSummary[]>([])
  const [active, open] = useState<Project>()
  useDeviceSync(screen === 'library', active?.id)
  const [dialog, show] = useState('')
  const [error, fail] = useState('')
  const [session, auth] = useState<Session>({ status: 'disconnected', sharing: false })
  const plan = useDevice('plan')
  const [planVersion, updatePlan] = useState(0)
  const planUpdates = useRef<BroadcastChannel | null>(null)
  const cloud = useDevice('storage')
  const chatgpt = useChatGPTModels(session.sharing)
  const [waiting, wait] = useState(false)
  const [size, font] = useState(Number(localStorage.getItem('fontSize' + scope)) || 12.5)
  function resizeFont(delta: number) {
    const next = Math.max(12, Math.min(22, size + delta))
    font(next)
    localStorage.setItem('fontSize' + scope, String(next))
  }
  const reload = useCallback(async () => {
    list(await projectSummaries())
  }, [])
  useEffect(() => {
    const refresh = () => void reload().catch(() => fail('Could not reload the project library.'))
    const display = () => font(Number(localStorage.getItem('fontSize' + scope)) || 12.5)
    window.addEventListener('leafset-library', refresh)
    window.addEventListener('leafset-display', display)
    if (!demo && sessionStorage.openStorage) {
      sessionStorage.removeItem('openStorage')
      show('Storage')
    }
    return () => {
      window.removeEventListener('leafset-library', refresh)
      window.removeEventListener('leafset-display', display)
    }
  }, [])
  useEffect(() => {
    const initial = async () => {
      if (import.meta.env.DEV && demo) {
        document.title = 'Leafset · Developer preview'
        const data = await (await import('./demo')).examples()
        list(data.map(projectSummary))
        if (demo === 'editor') open(data.find((p) => p.files['methods.tex']) ?? data[0])
      } else if (screen === 'library') await reload()
    }
    initial().catch((error) => {
      record('startup', error)
      fail('Browser storage unavailable. Please enable site data.')
    })
  }, [])
  useEffect(() => {
    if (hosted || demo || typeof BroadcastChannel !== 'function') return
    const channel = new BroadcastChannel(planChannel)
    planUpdates.current = channel
    channel.onmessage = () => {
      sessionStorage.removeItem('creditsOff')
      auth({ status: 'disconnected', sharing: false })
      updatePlan((v) => v + 1)
    }
    return () => {
      channel.close()
      planUpdates.current = null
    }
  }, [])
  useEffect(() => {
    if (hosted && !plan) {
      auth({ status: 'disconnected', sharing: false })
      sessionStorage.removeItem('creditsOff')
      return
    }
    const controller = new AbortController()
    api('session', {}, controller.signal)
      .then((state) => {
        if (!controller.signal.aborted) auth(state)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [plan, planVersion])
  const [last, remember] = useState(() => (demo ? null : localStorage.getItem('lastEntry')))
  const badge = (method: string) =>
    last === method && (
      <span aria-hidden="true" className="lastEntry">
        Last used
      </span>
    )
  const [claudeEnabled, allowClaude] = useState(false)
  const [claude, displayClaude] = useState<ClaudeIdentity>()
  const profileUpdates = useRef<BroadcastChannel | null>(null)
  const profileVersion = useRef(0)
  const [authorizing, authorize] = useState<AbortController>()
  useEffect(() => {
    if (demo || android) return
    let live = true
    void connectionOptions()
      .then((options) => {
        if (live) allowClaude(options.claude)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    if (!claudeEnabled) return
    const channel =
      typeof BroadcastChannel === 'function' ? new BroadcastChannel('leafset-claude') : null
    profileUpdates.current = channel
    const refresh = () => {
      const version = ++profileVersion.current
      void claudeSession()
        .then((profile) => {
          if (version === profileVersion.current) displayClaude(profile)
        })
        .catch(() => {})
    }
    const resume = () => {
      if (!document.hidden) refresh()
    }
    if (channel)
      channel.onmessage = ({ data }) => {
        // A tab can request a refresh, but only the server supplies the profile.
        if (data === 'signed-out') {
          ++profileVersion.current
          displayClaude(undefined)
        } else if (data === 'signed-in') refresh()
      }
    refresh()
    document.addEventListener('visibilitychange', resume)
    return () => {
      ++profileVersion.current
      document.removeEventListener('visibilitychange', resume)
      channel?.close()
      profileUpdates.current = null
    }
  }, [claudeEnabled])
  useEffect(() => {
    if (!claude) return
    // Keep the server's original expiry even in a tab left open all day.
    const timer = window.setTimeout(() => {
      displayClaude((current) => (current === claude ? undefined : current))
    }, claude.remainingMs)
    return () => window.clearTimeout(timer)
  }, [claude])
  function updateClaude(profile?: ClaudeIdentity) {
    ++profileVersion.current
    displayClaude(profile)
    profileUpdates.current?.postMessage(profile ? 'signed-in' : 'signed-out')
  }
  async function connectClaude() {
    if (authorizing) return
    const controller = new AbortController()
    authorize(controller)
    try {
      const profile = await signInClaude(controller.signal)
      updateClaude(profile)
      if (screen === 'welcome') enter('Claude')
    } catch (e) {
      if (!controller.signal.aborted) fail((e as Error).message)
    } finally {
      authorize(undefined)
    }
  }
  function enter(method: string) {
    if (!demo) {
      sessionStorage.inside = 'yes'
      const entry = ['Local', 'ChatGPT', 'Claude'].includes(method) ? method : null
      remember(entry)
      try {
        if (entry) localStorage.setItem('lastEntry', entry)
        else localStorage.removeItem('lastEntry')
      } catch {
        /* A full store should not prevent entry. */
      }
    }
    navigate('forward', () => {
      set('library')
      show('')
    })
    // Other tabs may have changed the library while this tab was on the welcome screen.
    if (!demo) void reload().catch(() => fail('Could not load the project library.'))
  }
  function home() {
    if (!demo) sessionStorage.removeItem('inside')
    navigate('back', () => set('welcome'))
  }
  async function signIn(newProfile = false) {
    wait(true)
    show('')
    fail('')
    try {
      const state = await api('signin', {
        reconsent: !newProfile && session.status === 'connected' && !session.sharing,
        newProfile,
      })
      sessionStorage.removeItem('creditsOff')
      planUpdates.current?.postMessage('changed')
      auth(state)
      if (session.sharing && state.sharing) chatgpt.refreshModels()
      if (state.status !== 'connected')
        throw Error('The ChatGPT connection is unavailable. Continue locally to edit and compile.')
      if (state.sharing) chooseProvider('Connected')
      else if (screen === 'welcome') enter('ChatGPT')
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
  useEffect(() => {
    if (hosted && !cloud && target && !('folder' in target)) {
      pauseConnection(target)
      setTarget(undefined)
    }
  }, [cloud, target])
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
  const [returnToTool, setReturnToTool] = useState(false)
  const connections = (provider = '', current?: Project, tool = false) => {
    setReturnToTool(tool)
    if (current) capture(current)
    prefer(provider)
    show('AI connections')
  }
  const save = (next: Rules) => {
    assign(next)
    localStorage.leafsetRoutes = JSON.stringify(next)
  }
  // A profile can change the portrait, never the writing provider or plan access.
  const displayProfile: Session =
    claude && (last === 'Claude' || session.status !== 'connected')
      ? { ...claude, status: 'connected', sharing: false }
      : session
  const account: Account = {
    displayProfile,
    storage,
    projectSettings,
    links,
    connections,
    rules,
    setRoute: (task, route) => save({ ...rules, [task]: route }),
    selectKeyModel: (credential, model, effort) => {
      update((links) =>
        links.map((link) =>
          link.credential === credential &&
          connectionLabel(link) === 'Connected' &&
          (link.models.includes(model) || (link.manualModel && link.model === model))
            ? selectLinkModel(link, model, effort, link.manualModel)
            : link,
        ),
      )
    },
    ...chatgpt,
    session,
    settings,
    connect: () => show('Connect ChatGPT'),
  }
  function chooseProvider(provider: 'ChatGPT' | 'Claude' | 'Connected') {
    save({ ...rules, Chat: provider, Edit: provider })
    if (screen === 'welcome') enter(provider === 'Connected' ? 'ChatGPT' : provider)
    else show('')
  }
  const connected = session.status === 'connected'
  const claudeTesting = claudeEnabled && !claude && import.meta.env.VITE_LEAFSET_CLAUDE_PUBLIC !== 'true'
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
          <Hanami place="welcome" />
          <WelcomeLinks />
          <div className="welcomeContent">
            <h1>Your paper, in focus.</h1>
            <p>
              {appPlatform
                ? 'Write and build PDFs on this device, even offline.'
                : 'A LaTeX workspace for papers and resumes.'}
            </p>
            {appPlatform && (
              <button className="pill primary" onClick={() => enter('Local')}>
                Continue locally <ArrowRight />
                {badge('Local')}
              </button>
            )}
            <button
              className={appPlatform ? 'pill nativeProvider' : 'pill primary'}
              aria-description={last === 'ChatGPT' ? 'Last used' : undefined}
              onClick={
                connected && session.sharing ? () => chooseProvider('Connected') : account.connect
              }
            >
              {connected ? <Check /> : <img src={chatgptIcon} width={21} height={21} alt="" />}
              {demo ? 'Open developer preview' : 'Continue with ChatGPT'}
              {badge('ChatGPT')}
            </button>
            <div className="claudeEntry">
              <button
                className="pill claude"
                aria-describedby={claudeTesting ? 'claudeTesters' : undefined}
                aria-description={last === 'Claude' ? 'Last used' : undefined}
                onClick={() => {
                  if (claudeEnabled) {
                    if (claude) enter('Claude')
                    else void connectClaude()
                  } else if (hosted) show('Connect Claude')
                  else connections('Claude')
                }}
              >
                <span className="claudeSymbol" aria-hidden="true" />
                {claudeEnabled || hosted ? 'Continue with Claude' : 'Use Claude API key'}
                {badge('Claude')}
              </button>
              {claudeTesting && (
                <small id="claudeTesters">
                  <span>Sign-in may fail</span>
                  <span>
                    Invite only ·{' '}
                    <button
                      type="button"
                      aria-label="Use Claude API key"
                      onClick={() => connections('Claude')}
                    >
                      Use API key
                    </button>
                  </span>
                </small>
              )}
            </div>
            {!appPlatform && (
              <button
                className="guest"
                aria-description={last === 'Local' ? 'Last used' : undefined}
                onClick={() => enter('Local')}
              >
                Continue locally <ArrowRight />
                {badge('Local')}
              </button>
            )}
          </div>
          <footer className="row">
            {!appPlatform && (
              <>
                <a
                  href={import.meta.env.VITE_LEAFSET_REPOSITORY + '/releases/latest'}
                  target="_blank"
                  rel="noreferrer"
                >
                  Download apps
                </a>
                <span>·</span>
              </>
            )}
            <a href="/privacy">Privacy</a>
            <span>·</span>
            <a href="/terms">Terms</a>
          </footer>
        </main>
      )}
      {authorizing && (
        <Modal title="Connect Claude" close={() => authorizing.abort()}>
          <p role="status">Approve your profile in the Claude window. Model access is separate.</p>
          <button onClick={() => authorizing.abort()}>Cancel sign-in</button>
        </Modal>
      )}
      {!hosted && waiting && (
        <Modal title="Connecting to ChatGPT" close={() => void api('cancel')}>
          <p className="row">
            <LoaderCircle className="spin" />
            Finish signing in in your browser.
          </p>
          <button onClick={() => void api('cancel')}>Cancel sign-in</button>
        </Modal>
      )}
      <Feedback open={dialog === 'Feedback'} close={() => show('')} />
      {dialog && dialog !== 'Feedback' && (
        <Modal
          key={dialog}
          title={dialog}
          close={() => {
            show('')
            capture(undefined)
          }}
        >
          {hosted && dialog === 'Diagnostics' && <DiagnosticsSettings />}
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
              tool={returnToTool}
              proceed={(provider) => {
                if (screen === 'welcome') enter(provider)
                else if (returnToTool) show('')
                else show('Settings')
              }}
            />
          )}
          {dialog === 'Settings' && (
            <div className="preferences">
              <PortraitPicker
                key={displayProfile.avatarSeed ?? displayProfile.status}
                session={displayProfile}
              />
              <ThemePicker />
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
                <small>{target ? destinationName(target) : libraryName}</small>
                <ChevronRight />
              </button>
              <button className="setting" onClick={() => connections()}>
                <KeyRound />
                <span className="fill">AI connections</span>
                <LinkStatus links={links} />
                <ChevronRight />
              </button>
              <RouteSettings rules={rules} save={save} links={links} chatgpt={account.model} />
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
                      <ChatGPTModelSelect account={account} />
                      <button
                        className="modelRefresh"
                        title="Refresh models"
                        aria-label="Refresh models"
                        disabled={account.loading}
                        onClick={chatgpt.refreshModels}
                      >
                        <RefreshCw className={account.loading ? 'spin' : ''} />
                      </button>
                    </div>
                    <EffortPicker
                      metadata={account.model}
                      effort={account.effort}
                      onChange={account.selectChatGPTEffort}
                    />
                    {account.model &&
                      !account.model.reasoningEfforts?.length &&
                      !account.model.reasoningSupported && (
                        <small>ChatGPT manages reasoning effort for this connection.</small>
                      )}
                    {account.catalogError && <small role="alert">{account.catalogError}</small>}
                  </>
                ) : (
                  <button className="outline" onClick={account.connect}>
                    Connect ChatGPT
                  </button>
                )}
                {!hosted && !demo && connected && (
                  <button className="outline" onClick={() => signIn(true)}>
                    Use another ChatGPT account
                  </button>
                )}
                {demo ? (
                  <small>Preview requests stay on this device.</small>
                ) : (
                  connected && (
                    <div className="planActions">
                      <a target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
                        Plan usage
                      </a>
                      <button
                        onClick={async () => {
                          try {
                            if (hosted) disconnectDevice('plan')
                            else {
                              auth(await api('disconnect'))
                              planUpdates.current?.postMessage('changed')
                            }
                            sessionStorage.removeItem('creditsOff')
                          } catch (e) {
                            fail((e as Error).message)
                          }
                        }}
                      >
                        <LogOut />
                        {hosted ? 'Disconnect this tab' : 'Disconnect'}
                      </button>
                    </div>
                  )
                )}
              </div>
              {claudeEnabled && (
                <div className="providerSettings">
                  {claude ? (
                    <div className="setting">
                      <span className="claudeSymbol" aria-hidden="true" />
                      <span className="fill">Claude profile</span>
                      <button
                        onClick={async () => {
                          try {
                            await signOutClaude()
                            updateClaude()
                          } catch (e) {
                            fail((e as Error).message)
                          }
                        }}
                      >
                        <LogOut />
                        Sign out of Claude
                      </button>
                    </div>
                  ) : (
                    <button className="claudeSignIn" onClick={connectClaude}>
                      <span className="claudeSymbol" aria-hidden="true" />
                      Sign in with Claude
                    </button>
                  )}
                  <small>
                    {claude && (claude.identity.name || claude.identity.email)
                      ? (claude.identity.name || claude.identity.email) + ' · '
                      : ''}
                    {claudeTesting && 'Claude sign-in is limited to invited testers. '}
                    Profile only. Choose a model separately for writing.
                    {!claude && (
                      <>
                        {' '}
                        <a href="/privacy" target="_blank" rel="noreferrer">
                          Privacy
                        </a>{' '}
                        ·{' '}
                        <a href="/terms" target="_blank" rel="noreferrer">
                          Terms
                        </a>
                      </>
                    )}
                  </small>
                  <button className="outline" onClick={() => connections('Claude', snapshot)}>
                    Claude model options
                  </button>
                </div>
              )}
              {appPlatform && (
                <button
                  className="setting"
                  onClick={() => {
                    if (android) window.LeafsetAndroid?.postMessage('checkUpdates')
                    else window.LeafsetDesktop?.checkUpdates()
                  }}
                >
                  <RefreshCw />
                  <span className="fill">Check for updates</span>
                  <small>v{import.meta.env.VITE_LEAFSET_VERSION}</small>
                </button>
              )}
              {hosted && !android && <DiagnosticsLink open={() => show('Diagnostics')} />}
              {android ? (
                <a
                  className="setting"
                  href={import.meta.env.VITE_LEAFSET_REPOSITORY + '/issues'}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageSquarePlus />
                  <span className="fill">Report an issue on GitHub</span>
                  <ArrowUpRight />
                </a>
              ) : (
                <button
                  className="setting"
                  onClick={() => {
                    capture(undefined)
                    show('Feedback')
                  }}
                >
                  <MessageSquarePlus />
                  <span className="fill">Feedback</span>
                  <ChevronRight />
                </button>
              )}
            </div>
          )}
          {(hosted || appPlatform) && (dialog === 'Connect ChatGPT' || dialog === 'Connect Claude') && (
            <WebProvider
              name={dialog === 'Connect Claude' ? 'Claude' : 'ChatGPT'}
              choose={chooseProvider}
              connectKey={() => connections(dialog === 'Connect Claude' ? 'Claude' : 'OpenAI', snapshot)}
            />
          )}
          {!hosted && !appPlatform && dialog === 'Connect ChatGPT' && (
            <>
              <p>
                Use your own eligible ChatGPT plan through this computer’s local Leafset server.
                Connecting opens OpenAI’s sign-in page. No API key is required.
              </p>
              <p>
                Windows protects the saved connection on this computer. Send shares your message and
                relevant document context. Use Preview request to inspect it first. Disconnect in
                Settings.
              </p>
              <p>
                After connecting, open{' '}
                <a target="_blank" rel="noreferrer" href="https://chatgpt.com/settings/usage">
                  ChatGPT usage settings
                </a>
                . Under Connected App Limits, turn on Leafset and save. Choose 100% to allow the full
                plan allowance. Keep extra credits off to avoid paid usage.
              </p>
              <button className="primary submit" onClick={() => signIn()}>
                Continue with ChatGPT <ArrowRight />
              </button>
              <button className="outline" onClick={() => signIn(true)}>
                Use another ChatGPT account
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
function WebProvider({
  name,
  choose,
  connectKey,
}: {
  name: 'ChatGPT' | 'Claude'
  choose: (name: 'ChatGPT' | 'Claude' | 'Connected') => void
  connectKey: () => void
}) {
  return (
    <div className="connectStack">
      {name === 'ChatGPT' && !appPlatform && (
        <DeviceLink kind="plan" label="Connect my ChatGPT plan" connected={() => choose('Connected')} />
      )}
      <button className="outline" onClick={connectKey}>
        <KeyRound />
        Use {name === 'ChatGPT' ? 'OpenAI' : 'Claude'} API key
      </button>
      <small>API usage is billed separately by the provider.</small>
      <p>Prefer to copy prompts and paste replies yourself?</p>
      <a
        className="providerVisit"
        href={apps[name]}
        target="_blank"
        rel="noreferrer"
        onClick={() => choose(name)}
      >
        Open {name} <ArrowUpRight />
      </a>
    </div>
  )
}
const requested = location.hash.slice('#pair-'.length)
const pairing =
  !hosted &&
  location.origin === localOrigin &&
  location.hash.startsWith('#pair-') &&
  Object.hasOwn(purposes, requested)
createRoot(document.getElementById('root')!, {
  onUncaughtError(error) {
    record('application', error)
    console.error(error)
  },
  onRecoverableError(error) {
    record('application', error)
  },
}).render(
  ['/privacy', '/terms'].includes(location.pathname) ? (
    <Policies privacy={location.pathname === '/privacy'} />
  ) : pairing ? (
    <DeviceWindow kind={requested as Purpose} />
  ) : (
    <App />
  ),
)
