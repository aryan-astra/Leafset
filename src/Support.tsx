import { android, appPlatform, hosted } from './hosted'
import { Hanami } from './Hanami'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ArrowLeft, Star } from 'lucide-react'
import { donationSky } from './donationSky'
import { Brand } from './brand/Brand'
import './support.css'
const repo = import.meta.env.VITE_LEAFSET_REPOSITORY
function Repository() {
  const [stars, setStars] = useState<number>()
  const [asOf, setAsOf] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      if (document.hidden || android) return
      try {
        const response = await fetch('/api/repository', { signal: controller.signal })
        if (!response.ok) return
        const data = await response.json()
        if (
          repo === 'https://github.com/' + data.slug &&
          Number.isSafeInteger(data.stars) &&
          data.stars >= 0
        ) {
          setStars(data.stars)
          setAsOf(data.asOf ? new Date(data.asOf).toLocaleDateString() : '')
        }
      } catch {
        // The repository link stays usable if the public count is unavailable.
      }
    }
    void refresh()
    const timer = setInterval(refresh, 600000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(timer)
      controller.abort()
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const count = stars?.toLocaleString('en-US')
  return (
    <a
      className="repository"
      href={repo}
      target="_blank"
      rel="noreferrer"
      title={asOf ? 'GitHub stars as of ' + asOf : 'Star Leafset on GitHub'}
      aria-label={
        count === undefined
          ? 'Leafset on GitHub'
          : `Leafset on GitHub, ${count} ${stars === 1 ? 'star' : 'stars'}`
      }
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M12 1C5.93 1 1 5.93 1 12c0 4.87 3.16 9 7.52 10.45.55.1.75-.24.75-.53v-2.05c-3.06.67-3.7-1.29-3.7-1.29-.5-1.27-1.22-1.61-1.22-1.61-1-.68.08-.67.08-.67 1.11.08 1.69 1.14 1.69 1.14.98 1.69 2.58 1.2 3.21.92.1-.71.38-1.2.7-1.47-2.44-.28-5.01-1.22-5.01-5.44 0-1.2.43-2.18 1.13-2.95-.11-.28-.49-1.4.11-2.91 0 0 .93-.3 3.03 1.13a10.4 10.4 0 0 1 5.52 0c2.1-1.43 3.02-1.13 3.02-1.13.61 1.51.23 2.63.12 2.91.7.77 1.13 1.75 1.13 2.95 0 4.23-2.57 5.16-5.02 5.43.4.34.75 1.01.75 2.04v3c0 .29.2.64.76.53A11 11 0 0 0 12 1Z"
        />
      </svg>
      <span className="repoName">GitHub</span>
      <span className="repoCount">
        <Star aria-hidden="true" fill="currentColor" />
        {count ?? '–'}
      </span>
    </a>
  )
}
export function Donate({ compact = false }: { compact?: boolean }) {
  const link = useRef<HTMLAnchorElement>(null)
  const galaxy = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    return donationSky(link.current!, galaxy.current!)
  }, [])
  return (
    <a
      ref={link}
      className={'donate' + (compact ? ' compact' : '')}
      aria-label="Support me"
      title="Support me on Buy Me a Coffee"
      href="https://buymeacoffee.com/ryanlovescaffeine"
      target="_blank"
      rel="noreferrer"
    >
      <canvas aria-hidden="true" className="donationSky" ref={galaxy} />
      {!compact && <span className="donationLabel">Support me</span>}
    </a>
  )
}
export function WelcomeLinks() {
  return (
    <div className="welcomeLinks">
      <Brand write />
      <nav aria-label="Support">
        <Repository />
        <Donate />
      </nav>
    </div>
  )
}
export function Policies({ privacy }: { privacy: boolean }) {
  const title = privacy ? 'Privacy' : 'Terms'
  document.title = title + ' · Leafset'
  return (
    <main className="policy">
      <Hanami place="policy" />
      <nav>
        <a href="/">
          <Brand />
        </a>
        <a href="/">
          <ArrowLeft />
          Back to Leafset
        </a>
      </nav>
      <article>
        <h1>{title}</h1>
        <small>Updated 28 December 2026</small>
        {privacy ? (
          <>
            <p>
              Leafset saves projects and preferences on this device. It compiles documents locally.
              Clearing browser or app data can erase your work. Keep an independent backup.
            </p>
            <h2>Installed apps</h2>
            <p>
              The desktop and Android apps include their own editor and TeX compiler. They check GitHub
              Releases for updates at startup and when you request a check. GitHub receives normal
              connection details, including your IP address. Update checks send no project data. You
              choose when to download updates. The apps do not send usage reports.
            </p>
            <h2>Hosting and optional diagnostics</h2>
            <p>
              Cloudflare serves the web edition and processes network requests, including your IP
              address, to deliver and protect the site. The desktop server runs locally. Each edition has
              separate browser storage.
            </p>
            <p>
              On leafset.pages.dev, daily counts of visits, actions and error categories are on by
              default. These counts have no browser identifier or document details. You can turn them off
              in Settings → Diagnostics. We respect previous opt-outs, Global Privacy Control and Do Not
              Track. The local edition sends no usage reports.
            </p>
            <p>
              If you turn on detailed diagnostics, Cloudflare Web Analytics measures visits and
              performance. Its beacon can receive the page address, referrer and browser, region and
              timing information. See{' '}
              <a
                href="https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/"
                rel="noreferrer"
                target="_blank"
              >
                Cloudflare’s data collection guide
              </a>{' '}
              and{' '}
              <a
                href="https://developers.cloudflare.com/web-analytics/faq/"
                rel="noreferrer"
                target="_blank"
              >
                retention details
              </a>
              .
            </p>
            <p>
              Detailed diagnostics also save a random identifier in this browser and store a digest in a
              private Cloudflare D1 database. It counts active browsers and helps the maintainer
              investigate problems. An open, visible tab checks in every two minutes. Reports can include
              the time, release, activity, browser family and major version, operating system,
              approximate viewport, available processor and memory estimates, connectivity, compiler,
              build time, file count, total and largest file sizes, error category and application line
              and column.
            </p>
            <p>
              Automatic reports exclude filenames, paths, document contents, chats, keys, raw logs and
              error messages. In Settings → Diagnostics, a separate report can include up to 24 filenames
              and sizes. Review the list and confirm before sending. Names may identify you or a research
              project.
            </p>
            <p>
              Activity and error records expire after 30 days. Inactive identifiers expire after 30 days
              without contact. Old records are removed in batches as data arrives. Counts without
              identifiers can remain. Turn off Diagnostics in Settings to request removal of this
              browser’s D1 reports and identifier. Do this before clearing site data. If offline, Leafset
              retries when you reconnect or revisit. Reload open tabs to stop an already loaded
              Cloudflare beacon. Deleting reports does not erase Cloudflare’s aggregate statistics.
            </p>
            <h2>Feedback</h2>
            <p>
              When you submit feedback, the category, message, time and optional reply address go to
              Leafset’s private Cloudflare database. The maintainer uses them to answer you and fix
              problems. Nothing from your project or account is attached automatically. Never include
              credentials or private documents. Messages expire after 90 days. To limit spam, the service
              counts submissions using a keyed digest of your network address that changes hourly.
              Expired entries are removed in batches as new submissions arrive.
            </p>
            <h2>Model providers and agents</h2>
            <p>
              A key connected directly in the browser goes to the chosen provider. Leafset keeps it in
              tab memory until you disconnect, reload, close the page or leave it unused for an hour.
              Only use a trusted browser and extensions. Other scripts with page access could read a key.
              Use a restricted key with a spending limit where possible.
            </p>
            <p>
              Send or Enter shares your message and relevant document excerpts, filenames and recent
              conversation with the selected provider. Use Preview request to inspect the context first.
              Check your provider’s retention and usage policies. In the web edition, you can also copy
              the prompt and share it yourself.
            </p>
            <p>
              Your last welcome option is saved in this browser. When you connect ChatGPT, Leafset
              displays the name and email your session provides. In Whiteboard to LaTeX, Send photo
              shares a resized image of the chosen photo or PDF page and your optional question with the
              selected provider. Local transcription, tracing and page previews stay on this device.
            </p>
            <p>
              If you sign in with Claude, Leafset verifies your identity on the server. An encrypted,
              HTTP-only cookie holds your approved display name, verified email if available and a
              portrait seed for up to eight hours. Sign out of Claude in Settings to clear it. Leafset
              discards Claude’s sign-in tokens after verification. Signing in does not send your work to
              Claude, connect a drive or enable model billing.
            </p>
            <p>
              For Sarvam, the browser loads public models and checks your key on your first model
              request. The local server checks your key through Document AI without uploading a file.
              Recording starts when you choose Start recording. Transcribe with Sarvam sends that clip.
              Read aloud and Translate send the passage shown. Extract text sends a resized page image.
              Sarvam may retain submitted data. Review its{' '}
              <a
                href="https://docs.sarvam.ai/api/platform/data-retention"
                target="_blank"
                rel="noreferrer"
              >
                data policy
              </a>{' '}
              before sharing sensitive work. Adding a result to a message leaves it in your draft until
              you send it to your chosen writing provider.
            </p>
            <p>
              You can pair a web tab with Leafset on this computer. Approve each type of access in the
              local window. The web tab passes the keys, storage tokens, requests or backups you provide
              directly to that window. These transfers stay off Leafset’s hosting servers. The local
              server holds API keys in memory and sends them to the selected provider. Windows protects
              saved ChatGPT credentials. Closing the local window ends access for that tab. To sign out
              of a saved ChatGPT connection, disconnect in local Settings.
            </p>
            <p>
              A local agent you authorize can access the shared project while the connection is enabled.
              The agent’s settings determine where it processes your data.
            </p>
            <h2>Literature search</h2>
            <p>
              Pressing Search sends your query to Crossref or arXiv. In the web edition, a Leafset
              function on Cloudflare forwards the query. The function does not save it in the diagnostics
              database. Review the search box before submitting.
            </p>
            <h2>Sharing with other people</h2>
            <p>
              A live invitation gives trusted participants access to all project files, comments and
              build settings. Other editors retain local copies when you disconnect. Don’t put secrets in
              project files.
            </p>
            <p>
              Invitation and reply codes contain network details. Exchange them privately. STUN and TURN
              services can see network addresses. WebRTC encrypts data between browsers.
            </p>
            <h2>Device sync and backups</h2>
            <p>
              Connecting a drive opens a separate library. Your browser transfers project files,
              comments, build settings, stars and display preferences to the storage you select. Existing
              local projects stay separate unless you copy them. Drive sign-in is independent of AI
              connections. We don’t match accounts by email or API key.
            </p>
            <p>
              For direct sign-in, the Leafset server exchanges authorization codes and processes a
              provider account or drive identifier. It returns an encrypted, HTTP-only cookie containing
              a renewal credential and an account identifier derived from the provider, valid for up to
              30 days per renewal. Access tokens stay in memory. Your browser transfers the files
              directly to the provider. For desktop folders, your sync app handles cloud delivery.
            </p>
            <p>
              ZIP snapshots are unencrypted. Keep the folder private. Sync runs while Leafset is open.
              Deleting a local project leaves its cloud versions intact. Disconnecting stops sync and
              retains the offline library, remembered folder and existing backups. On a shared device,
              clear site data after checking your backups. You can revoke access in your storage
              provider’s settings.
            </p>
            <h2>External links</h2>
            <p>
              The server checks GitHub for Leafset’s public star count without sending your project or
              your credentials. Donation and repository links open third-party websites. Their own
              privacy terms apply.
            </p>
          </>
        ) : (
          <>
            <p>
              Leafset is a browser workspace for writing, reviewing and compiling documents. The web
              edition runs on Cloudflare. You can authorize a local Leafset window for integrations that
              need a desktop server. Keep backup copies and check your final output. You’re responsible
              for choosing a private sync destination and checking available space. Closing the app or
              losing connectivity can interrupt a transfer. Review any conflicting versions.
            </p>
            <h2>Your work</h2>
            <p>
              Use material you have permission to edit and share. Check generated text, equations,
              citations and research results before submitting or publishing. Follow your institution’s
              rules on collaboration and AI assistance.
            </p>
            <h2>Connected services</h2>
            <p>
              You choose the accounts and agents you use. Their own terms, limits and fees apply. Check
              pricing before authorizing requests. Donations are optional and do not provide model
              credits. Get permission to record others before sharing their speech. Review transcriptions
              and translations before relying on them.
            </p>
            <h2>Working together</h2>
            <p>
              Invite only trusted editors. They can edit or remove files and retain copies. Network
              interruptions, browser shutdowns or expired credentials can delay updates. Check sync
              status before leaving and reconnect to exchange offline edits.
            </p>
            <h2>Responsible use</h2>
            <p>
              Only share material you are authorized to disclose, including filenames in an optional
              report. Respect collaborators’ privacy. Do not abuse the service, send fabricated reports
              or interfere with other users. You retain your rights to your documents.
            </p>
            <h2>Availability</h2>
            <p>
              The pilot may change. Verify backups regularly, and export important work before clearing
              site data or moving between browser profiles.
            </p>
          </>
        )}
        <h2>Source and contact</h2>
        <p>
          Leafset is maintained by{' '}
          <a href="https://github.com/aryan-astra" target="_blank" rel="noreferrer">
            Aryan Shukla
          </a>
          . Use Settings → Feedback to report a problem or ask a privacy question. Include a reply
          address if you want a response. You can also use the maintainer’s profile. Keep private
          documents, credentials and diagnostics out of public issues.
        </p>
        <p>
          <a
            href={repo + '/tree/' + (import.meta.env.VITE_LEAFSET_REVISION || 'main')}
            target="_blank"
            rel="noreferrer"
          >
            Leafset source
          </a>
          {(hosted || appPlatform) && (
            <>
              {' '}
              · <a href="/core/busytex/SOURCES.txt">Compiler sources and notices</a> ·{' '}
              <a href="/core/busytex/LICENSE-AGPL.txt">GNU AGPL</a>
            </>
          )}
          {appPlatform && (
            <>
              {' '}
              · <a href="/THIRD-PARTY-NOTICES.txt">App sources and licenses</a>
            </>
          )}
        </p>
        <a href={privacy ? '/terms' : '/privacy'}>
          {privacy ? 'Terms' : 'Privacy'}
          <ArrowUpRight />
        </a>
      </article>
    </main>
  )
}
