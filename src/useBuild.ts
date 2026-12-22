import { useEffect, useRef, useState } from 'react'
import { Compiler, type Output } from './compile'
import type { Project } from './project'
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
  const fresh = matches(built?.project, p)
  const output = candidate || built?.output
  function accept(project: Project, output: Output) {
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
    try {
      return await compiler.current.build(project)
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
    try {
      const result = built && matches(built.project, project) ? built.output : await run(project)
      if (!matches(latest.current, project)) {
        fail('Source changed during build. Build again for the newest revision.')
        return
      }
      accept(project, result)
      if (exportFile) download(latest.current.name + '.pdf', result.pdf, 'application/pdf')
    } catch (e) {
      fail((e as Error).message)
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
    // Load the local runtime in parallel with editing. Never compile on open.
    const id = setTimeout(() => void worker.prepare().catch(() => {}), 350)
    return () => {
      clearTimeout(id)
      worker.stop()
    }
  }, [])
  useEffect(() => {
    if (!busy && auto && !fresh && !matches(attempted.current, p)) {
      const id = setTimeout(() => void build(), 950)
      return () => clearTimeout(id)
    }
  }, [auto, busy, p.main, p.files, p.engine, fresh])
  useEffect(() => {
    fail('')
    preview(undefined)
  }, [p.main, p.files, p.engine])
  return {
    build,
    validate: run,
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
