import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Check, Copy, Link2, Users, WifiOff } from 'lucide-react'
import { type Project, project } from './project'
import { LiveRoom, invitationId, network } from './LiveRoom'
import { library, persist } from './storage'
import { flushBackups } from './backgroundBackup'
import './live.css'

const opening = new Map<string, { room: LiveRoom; saved: (ok: Promise<boolean>) => void }>()
type Change = (p: Partial<Project>, why?: string) => void
export function useLive(
  p: Project,
  latest: RefObject<Project>,
  change: Change,
  flush: () => Promise<boolean>,
  remote: Change,
) {
  const [room] = useState(
    () => opening.get(p.id)?.room ?? new LiveRoom(p.shared?.id || crypto.randomUUID(), p.shared),
  )
  const [, tick] = useState(0)
  const [, refresh] = useState(0)
  const [ending, setEnding] = useState(false)
  const [notice, warn] = useState('')
  room.changed = () => tick((n) => n + 1)
  room.save = async (fields) => {
    remote({ ...fields, shared: room.data.state })
    return flush()
  }
  useLayoutEffect(() => {
    const pending = opening.get(p.id)
    if (pending) {
      opening.delete(p.id)
      // The inviter may have edited again while the library saved the first copy.
      // Acknowledge the whole batch only after the workspace flushes the latest state.
      pending.saved(room.save(room.data.read()))
      return
    }
    if (p === latest.current && p.shared && room.put(p)) change({ shared: room.data.state })
  }, [p])
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (room.waiting) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    function recheck() {
      if (room.online.length) room.resync()
      refresh((n) => n + 1)
    }
    window.addEventListener('beforeunload', leave)
    window.addEventListener('online', recheck)
    return () => {
      window.removeEventListener('beforeunload', leave)
      window.removeEventListener('online', recheck)
      room.close()
    }
  }, [room])
  async function finish(force = false) {
    if (ending) return false
    setEnding(true)
    warn('')
    try {
      if (!(await flush())) return false
      for (let i = 0; i < 3; i++) {
        const at = latest.current
        const [delivered, backedUp] = await Promise.all([room.drain(), flushBackups(p.id)])
        if (!(await flush())) return false
        if (!force && (!delivered || !backedUp)) {
          warn(
            !delivered
              ? 'An editor has not acknowledged the latest changes. You can reconnect later.'
              : 'Cloud backup is pending. Your changes are saved in this browser.',
          )
          return false
        }
        if (at === latest.current || force) {
          room.close()
          room.changed()
          return true
        }
      }
      warn('An editor is still making changes. Wait a moment or leave with your local copy.')
      return false
    } finally {
      setEnding(false)
    }
  }
  return { room, finish, ending, notice, warn }
}
export type Live = ReturnType<typeof useLive>
const google = 'stun:stun.l.google.com:19302'
export function LivePanel({
  live,
  current,
  change,
  open,
  close,
}: {
  live?: Live
  current?: Project
  change?: Change
  open?: (p: Project) => void
  close: () => void
}) {
  const [room, setRoom] = useState(live?.room)
  const [alias, name] = useState(room?.config.alias === 'Editor' ? '' : (room?.config.alias ?? ''))
  const [input, enter] = useState(''),
    [code, output] = useState(''),
    [copied, copy] = useState(false)
  const [guest, join] = useState(!live),
    [busy, wait] = useState(false),
    [error, warn] = useState('')
  const [stun, server] = useState(
    room?.config.iceServers.find((s) => String(s.urls).startsWith('stun'))?.urls.toString() ?? '',
  )
  const relay = room?.config.iceServers.find((s) => String(s.urls).startsWith('turn'))
  const [turn, address] = useState(relay?.urls.toString() || ''),
    [username, user] = useState(relay?.username || ''),
    [password, secret] = useState(relay?.credential || '')
  const owned = useRef<LiveRoom | null>(null)
  const disposed = useRef(false)
  const [, refresh] = useState(0)
  const count = room?.online.length ?? 0
  const [started, start] = useState(false)
  useEffect(
    () => () => {
      disposed.current = true
      owned.current?.close()
      live?.room.cancel()
    },
    [],
  )
  useEffect(() => {
    if (started && count && room && !room.waiting) {
      output('')
      enter('')
      start(false)
      join(false)
    }
  }, [count, started, room?.waiting])
  async function pair() {
    wait(true)
    warn('')
    copy(false)
    try {
      const config = network(alias, stun.trim(), turn.trim(), username, password)
      if (!guest && code) {
        await room!.approve(input.trim())
        enter('')
        output('')
        start(true)
        return
      }
      let active = room
      if (guest) {
        const { id } = invitationId(input)
        if (active && active.data.id !== id)
          throw Error('That invitation belongs to another project. Use Import → Join live project.')
        if (!active) {
          const previous = (await library()).find((p) => p.shared?.id === id)
          if (previous)
            throw Error(
              'Open ' + previous.name + ' and choose Collaborate → Reconnect to merge your local work.',
            )
          if (disposed.current) return
          active = new LiveRoom(id)
          const incoming = active
          owned.current = incoming
          setRoom(incoming)
          incoming.changed = () => refresh((n) => n + 1)
          let accepting: Promise<boolean> | undefined
          incoming.save = async (fields) => {
            if (!accepting) {
              if (!fields || disposed.current) return false
              accepting = (async () => {
                const p = {
                  ...project(fields.name, fields.files, fields.main),
                  ...fields,
                  shared: incoming.data.state,
                }
                try {
                  await persist(p)
                  if (disposed.current) return false
                  owned.current = null
                  const ready = new Promise<boolean>((saved) =>
                    opening.set(p.id, { room: incoming, saved }),
                  )
                  open!(p)
                  return ready
                } catch {
                  opening.delete(p.id)
                  incoming.close()
                  setRoom(undefined)
                  output('')
                  start(false)
                  warn(
                    'Could not save the shared project. Check browser storage and ask for a new code.',
                  )
                  return false
                }
              })()
            }
            return accepting
          }
        }
      }
      if (!active) return
      active.config = config
      if (!guest && current) {
        active.put(current)
        change?.({ shared: active.data.state })
      }
      const next = await active.pair(guest ? input.trim() : undefined)
      if (disposed.current) {
        active.cancel()
        return
      }
      output(next)
      enter('')
      start(guest)
    } catch (e) {
      warn((e as Error).message || 'Check the code and network settings.')
      if (!live) {
        owned.current?.close()
        setRoom(undefined)
      }
    } finally {
      wait(false)
    }
  }
  const connected = room?.online ?? []
  const writer = current?.shared?.lastWriter
  return (
    <div className="connectStack livePanel">
      <p>
        {guest
          ? 'Exchange a reply code with the inviter to sync the entire project.'
          : 'Editors can change all files, comments and build settings. Each participant keeps a local copy.'}
      </p>
      {!!count ? (
        <div className="livePeers" role="status">
          <Users />
          <span>{connected.map((p) => p.alias).join(', ')}</span>
          <small>{room?.waiting ? 'Syncing…' : 'Synced'}</small>
        </div>
      ) : (
        current?.shared && (
          <div className="livePeers">
            <WifiOff />
            <small>
              Offline copy · {writer || 'Another editor'} made the last known change. Ask an editor to
              come online and exchange a new code to check for updates.
            </small>
          </div>
        )
      )}
      {room?.message && <small role="status">{room.message}</small>}
      {!code && !started && (
        <>
          <label>
            Display name
            <input
              value={alias}
              maxLength={48}
              placeholder="Editor"
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <details>
            <summary>Network options</summary>
            <div className="connectStack">
              <small>
                Direct connections work on a shared network. Across networks, use STUN for address
                discovery. A restrictive network may require your own TURN relay. Those services can see
                network addresses.
              </small>
              <button className="outline" onClick={() => server(stun === google ? '' : google)}>
                {stun === google ? 'Remove Google STUN' : 'Use Google STUN'}
              </button>
              <label>
                STUN URL
                <input
                  value={stun}
                  onChange={(e) => server(e.target.value)}
                  placeholder="stun:host:port"
                />
              </label>
              <label>
                TURN URL
                <input
                  value={turn}
                  onChange={(e) => address(e.target.value)}
                  placeholder="turns:host:port"
                />
              </label>
              {turn && (
                <>
                  <label>
                    Relay username
                    <input autoComplete="off" value={username} onChange={(e) => user(e.target.value)} />
                  </label>
                  <label>
                    Relay password
                    <input
                      type="password"
                      autoComplete="off"
                      value={password}
                      onChange={(e) => secret(e.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
          </details>
          <small>
            Codes include network details. Only share them privately with trusted editors. Keep both
            windows open.
          </small>
        </>
      )}
      {code && (
        <>
          <label>
            {guest ? 'Reply code' : 'Invitation code'}
            <textarea rows={2} readOnly value={code} onFocus={(e) => e.target.select()} />
          </label>
          <button
            className="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code)
                copy(true)
              } catch {
                warn('Select and copy the code manually.')
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy code'}
          </button>
          <small>
            {guest
              ? 'Return this code to the inviter. Wait here while they approve.'
              : 'The recipient chooses Import → Join live project. Verify their identity before approving their reply.'}
          </small>
        </>
      )}
      {!started && (guest || code) && (
        <label>
          {guest ? 'Invitation code' : 'Paste reply'}
          <textarea
            rows={2}
            placeholder={guest ? 'Paste an invitation code' : 'Reply code'}
            maxLength={33000}
            value={input}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
      )}
      {!started && (
        <button
          className="primary"
          disabled={busy || ((guest || !!code) && !input.trim())}
          onClick={pair}
        >
          <Link2 />
          {busy
            ? 'Preparing…'
            : guest
              ? 'Create reply'
              : code
                ? 'Approve sharing'
                : count
                  ? 'Invite another editor'
                  : 'Invite to project'}
        </button>
      )}
      {started && !code && <small role="status">Connecting…</small>}
      {live && !code && !count && current?.shared && (
        <button
          disabled={busy}
          onClick={() => {
            join(!guest)
            start(false)
            enter('')
            warn('')
          }}
        >
          {guest ? 'Invite instead' : 'Reconnect'}
        </button>
      )}
      {live && !!count && (
        <button
          disabled={live.ending}
          onClick={async () => {
            if (await live.finish()) close()
          }}
        >
          {live.ending ? 'Syncing…' : 'End session'}
        </button>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
