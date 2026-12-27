import * as Y from 'yjs'
import {
  safePath,
  isTex,
  mainCandidates,
  type Project,
  type Files,
  type SharedState,
} from './project.ts'
import type { Note } from './project.ts'

type Entry = Y.Map<unknown>
export type SharedFields = Pick<Project, 'name' | 'files' | 'comments' | 'main' | 'engine'>
function replace(text: Y.Text, value: string) {
  const old = text.toString()
  let from = 0,
    end = 0
  while (from < old.length && old[from] === value[from]) from++
  // Keep UTF-16 pairs intact when two code points share just one surrogate.
  if (from && /[\uDC00-\uDFFF]/.test(old.charAt(from))) from--
  while (
    end < Math.min(old.length, value.length) - from &&
    old[old.length - end - 1] === value[value.length - end - 1]
  )
    end++
  if (end && /[\uDC00-\uDFFF]/.test(old.charAt(old.length - end))) end--
  if (old.length - end > from) text.delete(from, old.length - end - from)
  if (value.length - end > from) text.insert(from, value.slice(from, value.length - end))
}
function valid(value: unknown): asserts value {
  if (!value) throw Error('Stopped an invalid project update.')
}
function unique(name: string, used: Set<string>) {
  let path = name,
    n = 1
  while (used.has(path.toLowerCase()))
    path = name.replace(/(\.[^/.]+)?$/, (suffix) => ' (' + ++n + ')' + suffix)
  used.add(path.toLowerCase())
  return safePath(path)
}
// Stable file IDs let a rename and an edit from different browsers converge.
export class SharedDocument {
  readonly doc = new Y.Doc()
  private entries = this.doc.getMap<Entry>('files')
  private meta = this.doc.getMap<string>('settings')
  private notes = this.doc.getMap<Note & { file: string }>('notes')
  private paths: Record<string, string> = {}
  private updates: Uint8Array[] = []
  private patch?: Uint8Array
  private previous?: SharedFields
  lastSync?: number
  readonly id: string
  constructor(id: string, state?: SharedState) {
    this.id = id
    if (state) {
      valid(state.id === id)
      for (const bytes of state.updates) Y.applyUpdate(this.doc, bytes)
      this.updates = state.updates
      this.lastSync = state.lastSync
      this.read()
    }
    this.doc.on('update', (bytes: Uint8Array) => {
      // Only the local persistence log needs the compacted snapshot.
      this.patch = bytes
      this.updates =
        this.updates.length >= 96 ? [Y.encodeStateAsUpdate(this.doc)] : [...this.updates, bytes]
    })
  }
  get state(): SharedState {
    return {
      id: this.id,
      updates: this.updates,
      lastWriter: this.meta.get('author') || 'Editor',
      lastSync: this.lastSync,
    }
  }
  get ready() {
    return !!this.entries.size
  }
  get pending() {
    return !!(this.doc.store.pendingStructs || this.doc.store.pendingDs)
  }
  diff(vector?: Uint8Array) {
    return Y.encodeStateAsUpdate(this.doc, vector)
  }
  vector() {
    return Y.encodeStateVector(this.doc)
  }
  merge(update: Uint8Array) {
    const prev = this.updates
    Y.applyUpdate(this.doc, update, 'remote')
    const fields = prev === this.updates ? undefined : this.read()
    // An update relayed via another editor can arrive before its dependencies.
    // Yjs emits only integrated changes. Its full encoding also keeps pending ones.
    if (this.pending) this.updates = [this.diff()]
    return fields
  }
  put(value: SharedFields, author: string) {
    const old = this.previous
    if (
      old &&
      value.files === old.files &&
      value.comments === old.comments &&
      value.main === old.main &&
      value.name === old.name &&
      value.engine === old.engine
    )
      return
    const before = this.updates
    this.doc.transact((transaction) => {
      const removed = Object.keys(this.paths).filter((name) => !Object.hasOwn(value.files, name))
      const added = Object.keys(value.files).filter((name) => !Object.hasOwn(this.paths, name))
      if (
        removed.length === 1 &&
        added.length === 1 &&
        old?.files[removed[0]] === value.files[added[0]]
      ) {
        this.paths[added[0]] = this.paths[removed[0]]
        delete this.paths[removed[0]]
      } else
        for (const path of removed) {
          this.entries.delete(this.paths[path])
          delete this.paths[path]
        }
      for (const [path, content] of Object.entries(value.files)) {
        if (old?.files[path] === content && this.paths[path]) continue
        const key = this.paths[path] ?? crypto.randomUUID()
        this.paths[path] = key
        let file = this.entries.get(key)
        if (!file) {
          file = new Y.Map()
          this.entries.set(key, file)
        }
        if (file.get('path') !== path) file.set('path', path)
        const body = file.get('body')
        if (typeof content === 'string') {
          if (body instanceof Y.Text) replace(body, content)
          else file.set('body', new Y.Text(content))
        } else if (
          !(body instanceof Uint8Array) ||
          body.length !== content.length ||
          !body.every((v, i) => v === content[i])
        )
          file.set('body', content)
      }
      const ids = new Set<string>()
      for (const [path, notes] of Object.entries(value.comments ?? {})) {
        if (!this.paths[path]) continue
        for (const note of notes) {
          ids.add(note.id)
          if (!this.notes.has(note.id)) this.notes.set(note.id, { ...note, file: this.paths[path] })
        }
      }
      for (const id of [...this.notes.keys()]) if (!ids.has(id)) this.notes.delete(id)
      for (const [key, field] of Object.entries({
        name: value.name,
        main: this.paths[value.main],
        engine: value.engine,
      })) {
        if (this.meta.get(key) !== field) this.meta.set(key, field)
      }
      if (transaction.changed.size && this.meta.get('author') !== author) this.meta.set('author', author)
    }, 'local')
    this.previous = value
    return before === this.updates ? undefined : this.patch
  }
  read(): SharedFields {
    valid(this.entries.size > 0 && this.entries.size <= 500 && this.notes.size <= 2000)
    const files: Files = {},
      paths: Record<string, string> = {},
      names = new Map<string, string>(),
      used = new Set<string>()
    let size = 0
    const encoder = new TextEncoder()
    for (const key of [...this.entries.keys()].sort()) {
      const entry = this.entries.get(key)!
      valid(entry instanceof Y.Map && key.length <= 80)
      const path = unique(safePath(String(entry.get('path'))), used)
      const body = entry.get('body')
      valid(body instanceof Y.Text || body instanceof Uint8Array)
      const value = body instanceof Y.Text ? body.toString() : body
      valid(!isTex(path) || typeof value === 'string')
      size += typeof value === 'string' ? encoder.encode(value).length : value.length
      valid(size <= 48 * 1024 * 1024)
      names.set(key, path)
      paths[path] = key
      files[path] = value
    }
    const comments: Record<string, Note[]> = {}
    for (const [id, n] of this.notes) {
      valid(
        n &&
          id === n.id &&
          [n.id, n.body, n.author, n.quote].every((s) => typeof s === 'string' && s.length <= 2000) &&
          Number.isSafeInteger(n.line) &&
          n.line > 0,
      )
      const path = names.get(n.file)
      if (path)
        (comments[path] ??= []).push({
          id,
          author: n.author,
          body: n.body,
          line: n.line,
          quote: n.quote,
        })
    }
    const root = names.get(this.meta.get('main') || '')
    const main = root && isTex(root) ? root : mainCandidates(files)[0]
    const engine = this.meta.get('engine') as Project['engine']
    const name = this.meta.get('name')
    const author = this.meta.get('author')
    valid(
      typeof name === 'string' &&
        name.length <= 500 &&
        main &&
        ['pdfLaTeX', 'LuaLaTeX', 'XeLaTeX'].includes(engine) &&
        typeof author === 'string' &&
        author.length <= 80,
    )
    this.paths = paths
    return (this.previous = { files, main, engine, name, comments })
  }
}
