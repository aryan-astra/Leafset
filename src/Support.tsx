import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ArrowLeft, Star } from 'lucide-react'
import { moonGarden } from './moonGarden'
import { Brand } from './brand/Brand'
import './support.css'
const repo = import.meta.env.VITE_LEAFSET_REPOSITORY
function Repository() {
  const [stars, setStars] = useState<number>()
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      if (document.hidden) return
      try {
        const response = await fetch('/api/repository', { signal: controller.signal })
        if (!response.ok) return
        const data = await response.json()
        if (
          repo === 'https://github.com/' + data.slug &&
          Number.isSafeInteger(data.stars) &&
          data.stars >= 0
        )
          setStars(data.stars)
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
      title="Star Leafset on GitHub"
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
  useEffect(() => {
    if (compact) return
    const desktop = matchMedia('(min-width: 640px)')
    let stop: (() => void) | undefined
    function layout() {
      stop?.()
      stop = desktop.matches ? moonGarden(link.current!) : undefined
    }
    layout()
    desktop.addEventListener('change', layout)
    return () => {
      stop?.()
      desktop.removeEventListener('change', layout)
    }
  }, [compact])
  return (
    <a
      ref={link}
      className={'donate' + (compact ? ' compact' : '')}
      aria-label="Donate"
      title="Support Leafset on Buy Me a Coffee"
      href="https://buymeacoffee.com/ryanlovescaffeine"
      target="_blank"
      rel="noreferrer"
    >
      {!compact && (
        <span className="moonGarden" aria-hidden="true">
          <canvas width="400" height="88" />
          <canvas width="320" height="154" />
        </span>
      )}
      <svg
        className="blossom"
        width="22"
        height="22"
        aria-hidden="true"
        viewBox="0 0 13 13"
        shapeRendering="crispEdges"
      >
        <path
          fill="#cc386c"
          d="M4 0h2v1H4zM7 0h2v1H7zM3 1h1v1H3zM6 1h1v1H6zM9 1h1v1H9zM3 2h1v1H3zM9 2h1v1H9zM1 3h3v1H1zM9 3h3v1H9zM0 4h1v1H0zM12 4h1v1H12zM0 5h1v1H0zM12 5h1v1H12zM1 6h1v1H1zM11 6h1v1H11zM2 7h1v1H2zM10 7h1v1H10zM2 8h1v1H2zM10 8h1v1H10zM1 9h1v1H1zM6 9h1v1H6zM11 9h1v1H11zM1 10h1v1H1zM5 10h1v1H5zM7 10h1v1H7zM11 10h1v1H11zM2 11h1v1H2zM4 11h1v1H4zM8 11h1v1H8zM10 11h1v1H10zM3 12h1v1H3zM9 12h1v1H9z"
        />
        <path
          fill="#ff8aae"
          d="M4 1h2v1H4zM7 1h2v1H7zM4 2h1v1H4zM4 3h1v1H4zM8 3h1v1H8zM1 4h2v1H1zM5 4h1v1H5zM7 4h1v1H7zM10 4h2v1H10zM1 5h1v1H1zM11 5h1v1H11zM2 6h2v1H2zM9 6h2v1H9zM3 7h1v1H3zM9 7h1v1H9zM3 8h1v1H3zM9 8h1v1H9zM2 9h1v1H2zM5 9h1v1H5zM7 9h1v1H7zM10 9h1v1H10zM2 10h1v1H2zM4 10h1v1H4zM8 10h1v1H8zM10 10h1v1H10zM3 11h1v1H3zM9 11h1v1H9z"
        />
        <path
          fill="#ffc1d8"
          d="M5 2h4v1H5zM5 3h3v1H5zM3 4h2v1H3zM6 4h1v1H6zM8 4h2v1H8zM2 5h3v1H2zM8 5h3v1H8zM4 7h1v1H4zM8 7h1v1H8zM4 8h1v1H4zM8 8h1v1H8zM3 9h2v1H3zM8 9h2v1H8zM3 10h1v1H3zM9 10h1v1H9z"
        />
        <path
          fill="#ea4a79"
          d="M5 5h3v1H5zM4 6h1v1H4zM6 6h1v1H6zM8 6h1v1H8zM5 7h1v1H5zM7 7h1v1H7zM5 8h1v1H5zM7 8h1v1H7z"
        />
        <path fill="#fff0cd" d="M5 6h1v1H5zM7 6h1v1H7zM6 8h1v1H6z" />
        <path fill="#ffbd45" d="M6 7h1v1H6z" />
      </svg>
      {!compact && <span className="donationLabel">Donate</span>}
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
        {privacy ? (
          <>
            <p>
              Leafset saves projects and preferences in this browser. It compiles your documents on this
              device. Clearing browser data can erase your work. Keep an independent backup.
            </p>
            <h2>Model providers and agents</h2>
            <p>
              Review each request before sending it to a model. The selected service receives the
              displayed text and instructions. Check your provider’s retention and usage policies.
              Literature searches send the query to the selected catalog.
            </p>
            <p>
              API keys stay in local server memory. This tab remembers temporary connection handles.
              Windows protects saved ChatGPT credentials. A local agent you authorize can access the
              shared project while the connection is enabled. Its own settings determine where it
              processes your data.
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
            <h2>Backups</h2>
            <p>
              If you connect storage, you can send project archives to the chosen destination. Automatic
              backups run when enabled. ZIP files are unencrypted. Access follows your storage provider’s
              permissions. Disconnecting leaves existing backups in place.
            </p>
            <h2>External links</h2>
            <p>
              The local server checks GitHub for Leafset’s public star count without sending your project
              or your credentials. Donation and repository links open third-party websites. Their own
              privacy terms apply.
            </p>
          </>
        ) : (
          <>
            <p>
              Leafset is a local pilot for writing, reviewing and compiling documents. Keep backup copies
              and check your final output.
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
              credits.
            </p>
            <h2>Working together</h2>
            <p>
              Invite only trusted editors. They can edit or remove files and retain copies. Network
              interruptions, browser shutdowns or expired credentials can delay updates. Check sync
              status before leaving and reconnect to exchange offline edits.
            </p>
            <h2>Availability</h2>
            <p>
              The pilot may change. Verify backups regularly, and export important work before clearing
              site data or moving between browser profiles.
            </p>
          </>
        )}
        <a href={privacy ? '/terms' : '/privacy'}>
          {privacy ? 'Terms' : 'Privacy'}
          <ArrowUpRight />
        </a>
      </article>
    </main>
  )
}
