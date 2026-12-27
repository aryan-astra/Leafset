import { demo } from './mode'
import { appPlatform } from './hosted'
import { cloudNames, type CloudProfile } from './cloudDrive'

export type LibraryProfile = CloudProfile | { provider: 'folder'; account: string }
const profileKey = 'leafset.library'
export function currentProfile(): LibraryProfile | undefined {
  if (demo) return
  try {
    const profile = JSON.parse(localStorage.getItem(profileKey) || 'null')
    if (
      profile &&
      /^[\w-]{36,43}$/.test(profile.account) &&
      (profile.provider === 'folder' || Object.hasOwn(cloudNames, profile.provider))
    )
      return profile
  } catch {
    /* Stay in local mode if the saved library is invalid. */
  }
}
export const profile = currentProfile()
export const libraryName = profile
  ? profile.provider === 'folder'
    ? 'Synced folder'
    : cloudNames[profile.provider]
  : appPlatform
    ? 'This device'
    : 'This browser'
export const scope = profile ? ':' + profile.provider + ':' + profile.account : ''
export async function switchLibrary(next?: LibraryProfile, disconnect?: () => Promise<void>) {
  if (demo) return
  // Per-library sync locks differ between accounts. Serialize changes to the
  // shared selection too, and check it again before revoking access or leaving.
  await navigator.locks.request(profileKey, { ifAvailable: true }, async (lock) => {
    if (!lock) throw Error('Another tab is switching libraries. Check the selection and try again.')
    const checkSelection = () => {
      const current = currentProfile()
      if (current?.provider !== profile?.provider || current?.account !== profile?.account)
        throw Error('Library changed in another tab. Reload to continue.')
    }
    checkSelection()
    if (disconnect) {
      await disconnect()
      checkSelection()
    }
    selectLibrary(next)
  })
}
function selectLibrary(next?: LibraryProfile) {
  if (next) {
    // Seed only appearance on first use. An existing drive's preferences take
    // precedence on the first successful pull.
    const suffix = ':' + next.provider + ':' + next.account
    for (const key of ['leafsetTheme', 'fontSize', 'projectLayout']) {
      const value = localStorage.getItem(key)
      if (value !== null && localStorage.getItem(key + suffix) === null)
        localStorage.setItem(key + suffix, value)
    }
    localStorage.setItem(profileKey, JSON.stringify(next))
  } else localStorage.removeItem(profileKey)
  sessionStorage.inside = 'yes'
  sessionStorage.openStorage = '1'
  location.reload()
}

const folders = new Map<string, FileSystemDirectoryHandle>()
async function folderStore() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('leafset-library-folders', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('handles')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return db
}
export async function savedFolder(account: string) {
  if (folders.has(account)) return folders.get(account)!
  const db = await folderStore()
  try {
    const ref = await new Promise<FileSystemDirectoryHandle>((resolve, reject) => {
      const req = db.transaction('handles').objectStore('handles').get(account)
      req.onsuccess = () =>
        req.result ? resolve(req.result) : reject(Error('Choose the same folder again.'))
      req.onerror = () => reject(req.error)
    })
    folders.set(account, ref)
    return ref
  } finally {
    db.close()
  }
}
export async function connectFolder(folder: FileSystemDirectoryHandle): Promise<LibraryProfile> {
  const db = await folderStore()
  try {
    const accounts = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const req = db.transaction('handles').objectStore('handles').getAllKeys()
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    for (const id of accounts) {
      if (await folder.isSameEntry(await savedFolder(String(id))).catch(() => false))
        return { provider: 'folder', account: String(id) }
    }
    const account = crypto.randomUUID()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('handles', 'readwrite')
      tx.objectStore('handles').put(folder, account)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    return { provider: 'folder', account }
  } finally {
    db.close()
  }
}
