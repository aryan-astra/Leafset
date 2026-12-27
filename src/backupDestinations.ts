import { maxBackup } from './backup'
import { api } from './changes'
import type { Link } from './routing'

export type Folder = FileSystemDirectoryHandle & {
  values: () => AsyncIterable<FileSystemHandle>
  queryPermission?: (options: { mode: 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (options: { mode: 'readwrite' }) => Promise<PermissionState>
}
export type CloudService = 'Dropbox'
export type Destination =
  | { folder: Folder }
  | { drive: Link }
  | { cloud: Pick<Link, 'credential' | 'expires'> & { provider: CloudService } }
export type Entry = { name: string; id: string; size?: number }
export type Service = CloudService | 'Google Drive'

export function destinationName(target: Destination) {
  return 'folder' in target ? target.folder.name : serviceName(target)
}

export function serviceName(target: Exclude<Destination, { folder: Folder }>): Service {
  return 'drive' in target ? 'Google Drive' : target.cloud.provider
}

export function connection(target: Exclude<Destination, { folder: Folder }>) {
  return 'drive' in target ? target.drive : target.cloud
}

export function needsReconnect(message: string) {
  return /cloud access denied or expired|connection expired|request \((?:401|403)\)/i.test(message)
}

export async function folderPermission(folder: Folder, request = false) {
  const mode = { mode: 'readwrite' } as const
  if (request && folder.requestPermission) return (await folder.requestPermission(mode)) === 'granted'
  return !folder.queryPermission || (await folder.queryPermission(mode)) === 'granted'
}

function encode(bytes: Uint8Array) {
  let result = ''
  for (let i = 0; i < bytes.length; i += 24576)
    result += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)))
  return result
}

export function copyName(projectName: string, date: number, suffix: string) {
  const safe = Array.from(projectName.replace(/[^\p{L}\p{N} _-]/gu, '-'))
    .slice(0, 48)
    .join('')
  return (
    'Leafset-' + new Date(date).toISOString().replace(/[:.]/g, '-') + ' ' + safe + ' ' + suffix + '.zip'
  )
}

export async function saveBackup(
  target: Destination,
  name: string,
  bytes: Uint8Array,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted()
  if (bytes.length > maxBackup) throw Error('Choose a ZIP under 48 MB.')
  if ('folder' in target) {
    const handle = await target.folder.getFileHandle(name, { create: true })
    const existing = await handle.getFile()
    signal?.throwIfAborted()
    // A previous write may have closed successfully before its acknowledgment.
    // Empty placeholders can be retried, but never replace a different archive.
    if (existing.size) {
      if (existing.size === bytes.length) {
        const saved = new Uint8Array(await existing.arrayBuffer())
        signal?.throwIfAborted()
        if (saved.every((byte, i) => byte === bytes[i])) return
      }
      throw Error('A different file already has this backup name. Move it aside and retry.')
    }
    const stream = await handle.createWritable()
    try {
      signal?.throwIfAborted()
      await stream.write(Uint8Array.from(bytes))
      signal?.throwIfAborted()
      await stream.close()
    } catch (e) {
      await stream.abort().catch(() => {})
      throw e
    }
    return
  }
  const body = { credential: connection(target).credential, bytes: encode(bytes), name, confirm: true }
  await api('drive' in target ? 'drive-save' : 'cloud-save', body, signal)
}

export async function listBackups(
  target: Destination,
  page: string,
): Promise<{ files: Entry[]; nextPageToken?: string }> {
  if ('folder' in target) {
    const files: Entry[] = []
    for await (const f of target.folder.values())
      if (f.kind === 'file' && /\.zip$/i.test(f.name)) files.push({ id: f.name, name: f.name })
    files.sort((a, b) => b.name.localeCompare(a.name))
    return { files }
  }
  return api('drive' in target ? 'drive-list' : 'cloud-list', {
    credential: connection(target).credential,
    page,
  })
}

export async function readBackup(target: Destination, entry: Entry) {
  if (Number(entry.size) > maxBackup) throw Error('Choose a ZIP under 48 MB.')
  if ('folder' in target) {
    const file = await (await target.folder.getFileHandle(entry.id)).getFile()
    if (file.size > maxBackup) throw Error('Choose a ZIP under 48 MB.')
    return new Uint8Array(await file.arrayBuffer())
  }
  const result = await api('drive' in target ? 'drive-read' : 'cloud-read', {
    credential: connection(target).credential,
    id: entry.id,
  })
  if (typeof result.bytes !== 'string' || result.bytes.length > Math.ceil(maxBackup / 3) * 4)
    throw Error('Invalid backup or ZIP over 48 MB.')
  const bytes = Uint8Array.from(atob(result.bytes), (c) => c.charCodeAt(0))
  if (!bytes.length || (entry.size !== undefined && Number(entry.size) !== bytes.length))
    throw Error('This backup changed or is incomplete. Refresh the list and retry.')
  return bytes
}

export async function forgetBackupDestination(target: Destination) {
  if (!('folder' in target))
    await api('drive' in target ? 'forget' : 'cloud-forget', {
      storage: true,
      credential: connection(target).credential,
    })
}
