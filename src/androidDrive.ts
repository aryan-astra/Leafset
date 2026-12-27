import type { Drive } from './cloudDrive.ts'
import { maxBackup } from './backup.ts'
import { idPattern } from './syncArchive.ts'

type Reply = { error?: string; cancelled?: boolean; account?: string; files?: [string, number][] }
type Channel = {
  postMessage: (message: string | ArrayBuffer) => void
  onmessage: ((event: MessageEvent<string | ArrayBuffer>) => void) | null
}
declare global {
  interface Window {
    LeafsetFolder?: Channel
  }
}

const uuid = new RegExp('^' + idPattern + '$')
const version = new RegExp('^ls2-' + idPattern + '-[a-f0-9]{32}-[a-f0-9]{32}\\.zip$')
const display = new RegExp('^ls2-display-[0-9]{10}-' + idPattern + '\\.json$')
const chunk = 256 * 1024

function validate(name: string, size: number) {
  const limit = version.test(name) ? maxBackup : display.test(name) ? 65536 : 0
  if (!Number.isSafeInteger(size) || size < 1 || size > limit)
    throw Error('Invalid or oversized Leafset sync file.')
}

// The native listener owns one stream. Serialize entire transfers, including cancellation,
// so a reconnect or visibility-triggered sync cannot take another transfer's reply.
let pending = Promise.resolve()
function exclusive<T>(work: () => Promise<T>) {
  const result = pending.then(work)
  pending = result.then(
    () => {},
    () => {},
  )
  return result
}

function send(data: object): Promise<Reply | ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const channel = window.LeafsetFolder
    if (!channel) throw Error('Folder sync requires the Android app. Update Leafset and try again.')
    channel.onmessage = ({ data }) => {
      channel.onmessage = null
      if (data instanceof ArrayBuffer) return resolve(data)
      try {
        const reply: Reply = JSON.parse(data)
        if (reply.cancelled) reject(new DOMException('Folder selection cancelled.', 'AbortError'))
        else if (reply.error) reject(Error(reply.error))
        else resolve(reply)
      } catch {
        reject(Error('Invalid Android folder response.'))
      }
    }
    channel.postMessage(data instanceof ArrayBuffer ? data : JSON.stringify(data))
  })
}

async function command(op: string, account: string, details?: object) {
  if ((op !== 'choose' || account) && !uuid.test(account)) throw Error('Invalid sync folder.')
  const reply = await send({ op, account, ...details })
  if (reply instanceof ArrayBuffer) throw Error('Unexpected sync file data.')
  return reply
}

export function chooseAndroidFolder(account = '') {
  return exclusive(async () => {
    const result = await command('choose', account)
    if (!result.account || !uuid.test(result.account) || (account && result.account !== account))
      throw Error('Choose the same sync folder again.')
    return { provider: 'folder' as const, account: result.account }
  })
}

export function disconnectAndroidFolder(account: string) {
  return exclusive(() => command('disconnect', account))
}

export function androidDrive(account: string, signal: AbortSignal): Drive {
  function transfer<T>(work: () => Promise<T>) {
    return exclusive(async () => {
      signal.throwIfAborted()
      try {
        return await work()
      } catch (error) {
        await command('cancel', account).catch(() => {})
        throw error
      }
    })
  }
  return {
    list: () =>
      exclusive(async () => {
        signal.throwIfAborted()
        const { files } = await command('list', account)
        signal.throwIfAborted()
        if (!Array.isArray(files) || files.length > 4096) throw Error('Incomplete sync folder list.')
        return files.map(([name, size]) => {
          validate(name, size)
          return { id: name, name, size }
        })
      }),
    read: ({ name, size }) =>
      transfer(async () => {
        validate(name, size)
        await command('read', account, { name, size })
        const bytes = new Uint8Array(size)
        for (let offset = 0; offset < size; offset += chunk) {
          signal.throwIfAborted()
          const part = await send({ op: 'next', account })
          if (!(part instanceof ArrayBuffer) || part.byteLength !== Math.min(chunk, size - offset))
            throw Error('Incomplete sync file. Try again.')
          bytes.set(new Uint8Array(part), offset)
        }
        signal.throwIfAborted()
        return bytes
      }),
    put: (name, bytes) =>
      transfer(async () => {
        validate(name, bytes.length)
        await command('stage', account, { name, size: bytes.length })
        for (let offset = 0; offset < bytes.length; offset += chunk) {
          signal.throwIfAborted()
          await send(Uint8Array.from(bytes.subarray(offset, offset + chunk)).buffer)
        }
        signal.throwIfAborted()
        await command('commit', account)
      }),
  }
}
