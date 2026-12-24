import { ArrowUpRight, ArrowLeft } from 'lucide-react'
import { Brand } from './brand/Brand'
import './support.css'
const url = import.meta.env.VITE_LEAFSET_REPOSITORY
const repo =
  typeof url === 'string' && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(url) ? url : undefined
export function Donate({ compact = false }: { compact?: boolean }) {
  return (
    <a
      className={'donate' + (compact ? ' compact' : '')}
      aria-label="Donate"
      title="Support Leafset on Buy Me a Coffee"
      href="https://buymeacoffee.com/ryanlovescaffeine"
      target="_blank"
      rel="noreferrer"
    >
      <svg
        className="steamCup"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
        aria-hidden="true"
      >
        <path d="M3.5 10.5h13v4A5.5 5.5 0 0111 20H9a5.5 5.5 0 01-5.5-5.5zM16.5 11h2a2.8 2.8 0 010 5.6h-2.3M2.5 21h15" />
        <g>
          <path d="M7 7.5C9 5.5 5.5 5 7.5 3" />
          <path d="M11 7C13.5 4.5 9 4 11.5 1.5" />
          <path d="M14.5 7.5C16.5 5 13 5 15 3" />
        </g>
      </svg>
      {!compact && <span>Donate</span>}
    </a>
  )
}
export function WelcomeLinks() {
  return (
    <div className="welcomeLinks">
      <Brand write />
      <nav aria-label="Support">
        {repo ? (
          <a href={repo} target="_blank" rel="noreferrer">
            GitHub <ArrowUpRight />
          </a>
        ) : (
          <span title="This project has no remote repository" className="unpublished">
            GitHub · Local
          </span>
        )}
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
              Donation and repository links open third-party websites. Their own privacy terms apply.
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
