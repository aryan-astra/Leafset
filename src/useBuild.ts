import { hosted } from './hosted'
import { record } from './diagnostics'
import { useEffect, useRef, useState } from 'react'
import { Compiler, type Output } from './compile'
import { sameSources, type Project } from './project'
import { download } from './storage'

const matches = (a: Project | undefined, b: Project) =>
  a?.files === b.files && a.main === b.main && a.engine === b.engine
type Built = { project: Project; output: Output }
export function useBuild(
  p: Project,
  latest: React.RefObject<Project>,
  change: (delta: Partial<Project>) => void,
) {
  const compiler = useRef(new Compiler())
  const [built, update] = useState<Built>()
  const [candidate, preview] = useState<Output>()
  const [busy, mark] = useState(false)
  const [auto, automatic] = useState(false)
  const [problem, fail] = useState('')
  const attempted = useRef<Project>(undefined)
  const pending = useRef(false)
  const previous = useRef<Built | undefined>(undefined)
  function lookup(project: Project) {
    return [built, previous.current].find((entry) => entry && sameSources(entry.project, project))
  }
  const fresh = !!built && sameSources(built.project, p)
  const output = candidate || built?.output
  function accept(project: Project, output: Output) {
    if (built && built.output !== output) {
      // Bound the retained alternate PDF and source map for quick undo and comparison.
      previous.current =
        built.output.pdf.byteLength < 5 * 1024 * 1024 &&
        built.output.map.length < 30000 &&
        Object.values(built.project.files).reduce((n, v) => n + v.length, 0) < 8000000
          ? built
          : undefined
    }
    update({ project, output })
    if (
      matches(project, latest.current) &&
      !latest.current.preview &&
      output.pdf.length <= 12 * 1024 * 1024 &&
      output.map.length < 40000
    ) {
      const { pdf, ...details } = output
      change({
        preview: { pdf: new Blob([Uint8Array.from(pdf)]), details: new Blob([JSON.stringify(details)]) },
      })
    }
    fail('')
    preview(undefined)
  }
  async function run(project: Project, signal?: AbortSignal) {
    if (pending.current) throw Error('Please finish the current build first.')
    mark(true)
    pending.current = true
    const stop = () => compiler.current.stop()
    signal?.addEventListener('abort', stop)
    const start = performance.now()
    try {
      const output = await compiler.current.build(project)
      record('built', undefined, output.ms, project)
      return output
    } catch (error) {
      if (!signal?.aborted && (error as Error)?.message !== 'Build stopped.')
        record('build', error, performance.now() - start, project)
      throw error
    } finally {
      mark(false)
      pending.current = false
      signal?.removeEventListener('abort', stop)
    }
  }
  async function build(exportFile = false) {
    const project = latest.current
    if (pending.current) return
    attempted.current = project
    fail('')
    preview(undefined)
    const changed = 'Source changed during build. Build again for the newest revision.'
    try {
      const result = lookup(project)?.output ?? (await run(project))
      if (!matches(latest.current, project)) {
        fail(changed)
        return
      }
      accept(project, result)
      if (exportFile) download(latest.current.name + '.pdf', result.pdf, 'application/pdf')
    } catch (e) {
      // Old line numbers can point into an unrelated revision or a different main file.
      fail(matches(latest.current, project) ? (e as Error).message : changed)
    }
  }
  useEffect(() => {
    const cached = p.preview
    if (!cached) return
    let live = true
    Promise.all([cached.pdf.arrayBuffer(), cached.details.text()])
      .then(([bytes, details]) => {
        if (live && matches(p, latest.current) && !pending.current) {
          const output = { ...JSON.parse(details), pdf: new Uint8Array(bytes) }
          update((current) => current ?? { project: p, output })
        }
      })
      .catch(() => {
        /* A manual build can always regenerate the preview. */
      })
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    const worker = compiler.current
    // The hosted engine is a large download. Wait for an explicit build.
    if (hosted) return () => worker.stop()
    // Load the local runtime in parallel with editing. Never compile on open.
    const lowMemory = ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4
    const id = setTimeout(() => {
      if (document.hidden || lowMemory || latest.current.preview) return
      void worker.prepare().catch(() => {})
    }, 500)
    return () => {
      clearTimeout(id)
      worker.stop()
    }
  }, [])
  useEffect(() => {
    if (!busy && auto && !fresh && !matches(attempted.current, p)) {
      const id = setTimeout(() => void build(), lookup(p) ? 0 : 950)
      return () => clearTimeout(id)
    }
  }, [auto, busy, p.main, p.files, p.engine, fresh])
  useEffect(() => {
    fail('')
    preview(undefined)
  }, [p.main, p.files, p.engine])
  return {
    build,
    validate: (project: Project, signal: AbortSignal) => {
      signal.throwIfAborted()
      return lookup(project) ? Promise.resolve(lookup(project)!.output) : run(project, signal)
    },
    accept,
    candidate,
    preview,
    output,
    problem,
    auto,
    busy,
    automatic,
    fresh,
    stop: () => compiler.current.stop(),
  }
}
