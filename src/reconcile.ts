import type { Drive, RemoteFile } from './cloudDrive.ts'
import { type Project, checkpoint } from './project.ts'
import type { ProjectSummary } from './librarySchema.ts'
import { idPattern, initialVersion, type encodeSync, type decodeSync } from './syncArchive.ts'

export type Cursor = {
  id: string
  version: string
  revision: number
  signature: string
  starred: boolean
  labelled?: boolean
}
export type Cursors = Record<string, Cursor>
type Replica = {
  signal?: AbortSignal
  cursors: Cursors
  save: () => void
  encode: typeof encodeSync
  decode: typeof decodeSync
  starred: (id: string) => boolean
  load?: (row: ProjectSummary) => Promise<Project>
  store: (project: Project, starred: boolean) => Promise<void>
  busy: (id: string) => boolean
}
type Version = { copies: RemoteFile[]; id: string; parent: string; version: string }
const pattern = new RegExp('^ls2-(' + idPattern + ')-([a-f0-9]{32})-([a-f0-9]{32})\\.zip$')
const conflictLabel = ' (conflict)'

// Each revision names its predecessor. Two offline writers produce two heads,
// regardless of clock skew or the order in which a provider lists their files.
export async function reconcile(
  drive: Drive,
  entries: RemoteFile[],
  projects: (Project | ProjectSummary)[],
  replica: Replica,
) {
  const versions = new Map<string, Version>()
  const locals = new Map(projects.map((p) => [p.id, p]))
  const { cursors, save, signal } = replica
  async function fullProject(row: Project | ProjectSummary) {
    if ('files' in row) return row
    if (!replica.load) throw Error('The project could not be opened for sync.')
    const project = await replica.load(row)
    signal?.throwIfAborted()
    if (project.id !== row.id || project.revision !== row.revision)
      throw Error('The project changed while syncing. Retry to include the latest edits.')
    return project
  }
  async function read({ copies, id, parent, version }: Version) {
    // Some providers allow duplicate names. Accept only a fully verified copy.
    let failure: unknown
    for (const entry of copies) {
      try {
        const bytes = await drive.read(entry)
        signal?.throwIfAborted()
        const result = await replica.decode(bytes, id, parent, version)
        signal?.throwIfAborted()
        return result
      } catch (e) {
        signal?.throwIfAborted()
        failure = e
      }
    }
    throw failure
  }
  let pulled = 0,
    sent = 0,
    pending = 0,
    conflicts = 0
  const errors: string[] = []
  for (const entry of entries) {
    const match = pattern.exec(entry.name)
    if (!match) continue
    const [, id, parent, version] = match
    const same = versions.get(version)
    if (same && (same.id !== id || same.parent !== parent))
      throw Error('Two incompatible sync files claim the same revision.')
    if (same) same.copies.push(entry)
    else versions.set(version, { copies: [entry], id, parent, version })
  }
  // An incomplete listing must not turn an older snapshot into a new conflict,
  // or silently leave this device with the only copy of an acknowledged project.
  const missing = new Set<string>()
  for (const p of projects) {
    const last = cursors[p.id]
    if (last && versions.get(last.version)?.id !== last.id) {
      missing.add(last.id)
      errors.push(p.name + ' · A synced ZIP is missing. Check the folder and retry.')
    }
  }
  for (const p of projects) {
    signal?.throwIfAborted()
    try {
      const last = cursors[p.id]
      const id = last?.id ?? p.id
      if (missing.has(id)) continue
      const starred = replica.starred(p.id)
      if (last?.revision === p.revision && last.starred === starred) continue
      const parent = last?.version ?? initialVersion
      // The conflict suffix belongs only to the local library. Do not rename
      // another device's original when saving an edit to this branch.
      const labelled = last?.labelled && p.name.endsWith(conflictLabel)
      const document = await fullProject(p)
      const source = labelled ? { ...document, name: p.name.slice(0, -conflictLabel.length) } : document
      const { bytes, signature, version } = await replica.encode(source, id, parent, starred)
      signal?.throwIfAborted()
      if (signature === last?.signature) {
        last.revision = p.revision
        save()
        continue
      }
      const existing = versions.get(version)
      if (existing) {
        // The previous attempt may have created the file but never finished writing.
        if (existing.id !== id || existing.parent !== parent)
          throw Error('The stored revision belongs to a different project or parent.')
        await read(existing)
      } else {
        const name = 'ls2-' + id + '-' + parent + '-' + version + '.zip'
        await drive.put(name, bytes)
        sent++
        versions.set(version, { id, parent, version, copies: [{ name, id: name, size: bytes.length }] })
      }
      cursors[p.id] = { id, version, signature, starred, revision: p.revision, labelled }
      save()
    } catch (e) {
      signal?.throwIfAborted()
      errors.push(p.name + ' · ' + (e as Error).message)
    }
  }
  const ancestors = new Set(
    [...versions.values()].filter((v) => versions.get(v.parent)?.id === v.id).map((v) => v.parent),
  )
  const heads = [...versions.values()]
    .filter((v) => !ancestors.has(v.version))
    .sort((a, b) => a.version.localeCompare(b.version))
  const used = new Set<string>()
  const known = new Map(Object.entries(cursors).map(([localId, c]) => [c.version, localId]))
  // Reserve exact matches first, then advance each local branch at most once.
  const reserved = new Set(heads.map((h) => known.get(h.version)).filter(Boolean))
  for (const head of heads) {
    signal?.throwIfAborted()
    const { id, parent, version } = head
    if (known.has(version) || missing.has(id)) continue
    try {
      let cursor = parent
      let localId: string | undefined
      const walked = new Set<string>()
      while (cursor !== initialVersion && !walked.has(cursor)) {
        walked.add(cursor)
        const candidate = known.get(cursor)
        if (
          candidate &&
          cursors[candidate]?.id === id &&
          !used.has(candidate) &&
          !reserved.has(candidate)
        ) {
          localId = candidate
          break
        }
        const previous = versions.get(cursor)
        if (previous?.id !== id) break
        cursor = previous.parent
      }
      if (localId) used.add(localId)
      const old = localId ? locals.get(localId) : undefined
      if (
        old &&
        (replica.busy(old.id) ||
          old.revision !== cursors[old.id].revision ||
          replica.starred(old.id) !== cursors[old.id].starred)
      ) {
        pending++
        continue
      }
      const conflict = !localId && (locals.has(id) || !!cursors[id])
      const key = localId ?? (conflict ? crypto.randomUUID() : id)
      const result = await read(head)
      const previous = old && (await fullProject(old))
      if (replica.busy(key) || (old && replica.starred(key) !== cursors[key].starred)) {
        pending++
        continue
      }
      const incoming = {
        ...result.project,
        id: key,
        revision: old ? old.revision + 1 : 0,
        history: previous ? checkpoint(previous, 'Before device sync') : [],
      }
      const labelled = key !== id && !incoming.name.endsWith(conflictLabel)
      if (labelled) incoming.name += conflictLabel
      await replica.store(incoming, result.starred)
      if (conflict) conflicts++
      cursors[key] = {
        id,
        version,
        revision: incoming.revision,
        signature: result.signature,
        starred: result.starred,
        labelled,
      }
      save()
      pulled++
    } catch (e) {
      signal?.throwIfAborted()
      errors.push((e as Error).message)
    }
  }
  return { sent, pulled, pending, conflicts, error: errors[0] }
}
