import type { Project } from './project.ts'

// Desktop updates include this file in the runtime fingerprint. Schema changes
// must ship with a compatible bundled editor for recovery without a web patch.
export const libraryVersion = 2

export function projectSummary(p: Project) {
  return {
    id: p.id,
    name: p.name,
    created: p.created,
    updated: p.updated,
    revision: p.revision,
    paths: Object.keys(p.files),
    shared: !!p.shared,
  }
}
export type ProjectSummary = ReturnType<typeof projectSummary>

export function upgradeLibrary(db: IDBDatabase, tx: IDBTransaction, previous: number) {
  const projects =
    previous === 0 ? db.createObjectStore('projects', { keyPath: 'id' }) : tx.objectStore('projects')
  if (previous < 2) {
    // getKey([id, expectedRevision]) checks a write without cloning the previous
    // files and history into JavaScript just to compare revision numbers.
    projects.createIndex('revision', ['id', 'revision'])
    const catalog = db.createObjectStore('catalog', { keyPath: 'id' })
    if (previous === 0) return
    // The upgrade is one transaction. Leave existing source records untouched
    // and backfill only one project's summary at a time.
    const cursor = projects.openCursor()
    cursor.onsuccess = () => {
      const row = cursor.result
      if (!row) return
      try {
        catalog.add(projectSummary(row.value))
        row.continue()
      } catch {
        tx.abort()
      }
    }
  }
}
