import { android, hosted } from './hosted.ts'
import { BusyTexRunner, PdfLatex, XeLatex, LuaLatex } from 'texlyre-busytex'
import { type Snapshot, textOf } from './project.ts'
import { gunzipSync, strFromU8 } from 'fflate'

export type Position = { page: number; line: number; file: string; y: number; x: number }
export function positions(bytes: Uint8Array | undefined, files: string[], main = '') {
  const points: Position[] = []
  if (!bytes) return points
  const directory = main.slice(0, main.lastIndexOf('/') + 1)
  const paths = [...files].sort((a, b) => b.length - a.length)
  const tags = new Map<string, string>()
  let page = 0,
    lastY = 0
  try {
    const text = strFromU8(bytes[0] === 31 ? gunzipSync(bytes) : bytes)
    // Avoid allocating an array of every line for large SyncTeX files.
    let start = 0
    while (start < text.length && points.length < 180000) {
      const end = text.indexOf('\n', start)
      const s = text.slice(start, end < 0 ? text.length : end)
      start = end < 0 ? text.length : end + 1
      if (s.startsWith('Input:')) {
        const [, tag, ...rest] = s.split(':')
        const path = rest.join(':').trimEnd().replaceAll('/./', '/').replace(/^\.\//, '')
        const local = path.startsWith('/') ? path : directory + path
        const file = paths.find((f) => local === f || local.endsWith('/' + f))
        if (file) tags.set(tag, file)
      } else if (s.startsWith('{')) page = Number(s.slice(1))
      else if (page) {
        const m = s.match(/^[xkgv(h\[](\d+),(\d+)(?:,\d+)?:(-?\d+),(-?\d+|=)/)
        if (!m) continue
        const file = tags.get(m[1])
        if (m[4] !== '=') lastY = Number(m[4])
        if (file && Number(m[2]) > 0)
          points.push({ file, line: Number(m[2]), page, x: +m[3] / 65781.76, y: lastY / 65781.76 })
      }
    }
  } catch {
    /* An absent map must not discard the PDF. */
  }
  return points
}
export type Output = { pdf: Uint8Array; map: Position[]; log: string; ms: number }
export class Compiler {
  runner?: BusyTexRunner
  reject?: (err: Error) => void
  ready?: Promise<void>
  prepare() {
    if (!this.runner) {
      const base = '/core/busytex'
      const runner = new BusyTexRunner({
        busytexBasePath: base,
        preloadDataPackages: [base + '/texlive-recommended.js'],
        initRetries: 0,
      })
      this.runner = runner
      this.ready = runner.initialize().then(
        () => {
          // Initialization can create its worker after an asynchronous cache check.
          if (this.runner !== runner) runner.terminate()
        },
        (e) => {
          runner.terminate()
          if (this.runner === runner) this.runner = undefined
          throw e
        },
      )
    }
    return this.ready!
  }
  stop() {
    this.runner?.terminate()
    this.runner = undefined
    this.reject?.(Error('Build stopped.'))
    this.reject = undefined
  }
  async build(p: Snapshot): Promise<Output> {
    if (this.reject) throw Error('A build is already running.')
    const start = performance.now()
    const ready = this.prepare()
    const r = this.runner!
    let completed = false
    const tool = new { pdfLaTeX: PdfLatex, XeLaTeX: XeLatex, LuaLaTeX: LuaLatex }[p.engine](r)
    const files = Object.entries(p.files)
    const source = files
      .filter(([k, v]) => k.endsWith('.tex') && typeof v === 'string')
      .map(([, v]) => v)
      .join('\n')
      // Consume escaped backslashes in pairs so only an unescaped % starts a comment.
      .replace(/\\[\\%]|%[^\r\n]*/g, ' ')
    let timer: number | undefined
    const stopped = new Promise<never>((_, reject) => {
      this.reject = reject
    })
    try {
      // A slow first load should not consume the document's compilation budget.
      timer = window.setTimeout(
        () =>
          this.reject?.(
            Error(
              hosted && !android
                ? 'The first build timed out. Check your connection and try again.'
                : 'Loading the local TeX engine timed out. Close unused tabs and try again.',
            ),
          ),
        hosted ? 300000 : 120000,
      )
      await Promise.race([ready, stopped])
      if (this.runner !== r) throw Error('Build stopped.')
      clearTimeout(timer)
      timer = window.setTimeout(
        () => this.reject?.(Error('Build timed out after 75 seconds. Check the source and try again.')),
        75000,
      )
      const result = await Promise.race([
        stopped,
        tool.compile({
          input: textOf(p.files, p.main),
          mainTexPath: p.main,
          additionalFiles: files
            .filter(([path]) => path !== p.main)
            .map(([path, content]) => ({ path, content })),
          shellEscape: false,
          remoteEndpoint: '',
          verbose: 'info',
          bibtex: /\\bibliography\s*\{/.test(source) && !/\\addbibresource/.test(source),
          biber: /\\addbibresource/.test(source),
          rerun: /\\(ref|pageref|eqref|tableofcontents|cite|bibliography|addbibresource)/.test(source),
        }),
      ])
      completed = true
      const log = (
        result.logs?.map((l) => l.log || l.stdout || l.stderr).join('\n') ||
        result.log ||
        ''
      ).slice(-100000)
      if (!result.success || !result.pdf?.length)
        throw Error(log || 'No PDF generated. Check the main file and installed packages.')
      return {
        pdf: result.pdf,
        map: positions(result.synctex, Object.keys(p.files), p.main),
        log,
        ms: Math.round(performance.now() - start),
      }
    } catch (e) {
      if (!completed) {
        r.terminate()
        if (this.runner === r) this.runner = undefined
      }
      throw e
    } finally {
      clearTimeout(timer)
      this.reject = undefined
    }
  }
}
export function diagnostic(message: string) {
  const issue =
    message.match(/^!\s*(.+)/m)?.[1] ||
    message.match(/.*:\d+:\s*(.*)/)?.[1] ||
    message.split('\n').filter(Boolean).at(-1) ||
    'Compilation failed'
  const line = Number(message.match(/^l\.(\d+)/m)?.[1] || 0)
  const file = [...message.split(/^!/m)[0].matchAll(/\((?:\.\/)?([^()\n]+?\.tex)\b/g)].at(-1)?.[1]
  return { issue, line, file }
}
