import { apply, parseReview, checkReferences, type Edit } from './changes.ts'
import { isTex, safePath, textOf, type Project, type Engine } from './project.ts'
import { validatePdfBatch, type PdfBatchRequest } from './pdfBatch.ts'

export const panels = [
  'source',
  'pdf',
  'chat',
  'files',
  'hide files',
  'expand',
  'split',
  'references',
  'history',
  'comments',
  'collaborate',
  'settings',
  'build log',
  'agent',
  'ai connections',
] as const
type Panel = (typeof panels)[number]
export type ViewAction =
  | { type: 'zoom'; value: 'in' | 'out' | 'fit' | number }
  | { type: 'page'; value: number }
  | { type: 'open_file'; file: string; line?: number }
  | { type: 'panel'; value: Panel }
type FileEdit = Edit & { file: string }
export type Action =
  | ViewAction
  | { type: 'build' | 'export_pdf' | 'export_zip' | 'checkpoint' }
  | { type: 'auto_build'; value: boolean }
  | { type: 'pdf_batch'; request: PdfBatchRequest }
  | { type: 'edit_files'; edits: FileEdit[] }
  | { type: 'new_file'; file: string; text: string }
  | { type: 'rename_file'; file: string; name: string }
  | { type: 'remove_file' | 'set_main'; file: string }
  | { type: 'compiler'; value: Engine }
  | { type: 'rename_project'; name: string }
  | { type: 'comment'; file: string; line: number; text: string }

function requireValid(
  ok: unknown,
  message = 'Invalid project action. Check the command and try again.',
): asserts ok {
  if (!ok) throw Error(message)
}
function only(item: unknown, allowed: string[]): asserts item is Record<string, unknown> {
  requireValid(
    item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      Object.keys(item).every((k) => allowed.includes(k)),
  )
}
function pathOf(p: Project, value: unknown, fresh = false) {
  requireValid(typeof value === 'string')
  const file = safePath(value)
  if (fresh) {
    requireValid(
      /\.(tex|cls|sty|bib|txt|md|csv|bst)$/i.test(file),
      'Use a supported text file extension.',
    )
    requireValid(
      !Object.keys(p.files).some((x) => x.toLowerCase() === file.toLowerCase()),
      'A file with this name already exists.',
    )
  } else requireValid(Object.hasOwn(p.files, file), 'That file is not in this project.')
  return file
}
function lineOf(p: Project, file: string, line: unknown) {
  requireValid(
    typeof p.files[file] === 'string' &&
      typeof line === 'number' &&
      Number.isSafeInteger(line) &&
      line > 0 &&
      line <= textOf(p.files, file).split(/\r\n?|\n/).length,
    'Choose an existing line in a text file.',
  )
  return line
}
// Accept data only, never UI selectors, scripts or URLs to execute.
export function parseAction(p: Project, input: unknown): Action {
  requireValid(input && typeof input === 'object' && 'type' in input)
  const item = input as Record<string, unknown>
  const { type, value, name, text, line } = item
  const fields = (...keys: string[]) => only(item, ['type', ...keys])
  const file = () => pathOf(p, item.file)
  switch (type) {
    case 'build':
    case 'export_pdf':
    case 'export_zip':
    case 'checkpoint':
      fields()
      return { type }
    case 'zoom':
      fields('value')
      requireValid(
        value === 'in' ||
          value === 'out' ||
          value === 'fit' ||
          (typeof value === 'number' && Number.isInteger(value) && value >= 50 && value <= 300),
        'Choose a zoom level from 50% to 300%.',
      )
      return { type, value }
    case 'page':
      fields('value')
      requireValid(
        typeof value === 'number' && Number.isSafeInteger(value) && value > 0,
        'Choose a positive page number.',
      )
      return { type, value }
    case 'panel':
      fields('value')
      requireValid(panels.includes(value as Panel), 'Unknown workspace panel.')
      return { type, value: value as Panel }
    case 'open_file':
      fields('file', 'line')
      return { type, file: file(), line: line === undefined ? undefined : lineOf(p, file(), line) }
    case 'auto_build':
      fields('value')
      requireValid(typeof value === 'boolean')
      return { type, value }
    case 'compiler':
      fields('value')
      requireValid(value === 'pdfLaTeX' || value === 'XeLaTeX' || value === 'LuaLaTeX')
      return { type, value }
    case 'pdf_batch': {
      fields('count', 'variants')
      const { type: _, ...request } = item
      validatePdfBatch(p, request as PdfBatchRequest)
      if (Array.isArray(item.variants))
        for (const variant of item.variants) only(variant, ['name', 'main', 'file', 'before', 'after'])
      return { type, request: request as PdfBatchRequest }
    }
    case 'rename_project':
      fields('name')
      requireValid(
        typeof name === 'string' && name.trim() && name.length <= 120 && !/[\p{Cc}\p{Cf}]/u.test(name),
        'Choose a project name up to 120 characters.',
      )
      return { type, name: name.trim() }
    case 'new_file':
      fields('file', 'text')
      requireValid(Object.keys(p.files).length < 500, 'This project already has 500 files.')
      requireValid(text === undefined || (typeof text === 'string' && text.length <= 30000))
      return { type, file: pathOf(p, item.file, true), text: text ?? '' }
    case 'set_main':
      fields('file')
      requireValid(isTex(file()) && typeof p.files[file()] === 'string', 'Choose a .tex file.')
      return { type, file: file() }
    case 'remove_file':
      fields('file')
      requireValid(file() !== p.main, 'Choose another main document before removing this file.')
      requireValid(!p.comments?.[file()]?.length, 'Resolve the comments on this file first.')
      return { type, file: file() }
    case 'rename_file': {
      fields('file', 'name')
      const next = pathOf(p, name, true)
      requireValid(
        typeof p.files[file()] === 'string' && (file() !== p.main || isTex(next)),
        'Only rename text files. Keep a .tex extension on the main file.',
      )
      requireValid(!p.comments?.[file()]?.length, 'Resolve the comments on this file first.')
      return { type, file: file(), name: next }
    }
    case 'comment':
      fields('file', 'line', 'text')
      requireValid(
        typeof text === 'string' && text.trim() && text.length <= 1800,
        'A comment must have 1–1,800 characters.',
      )
      requireValid(
        (p.comments?.[file()]?.length ?? 0) < 500 &&
          Object.values(p.comments ?? {}).flat().length < 2000,
        'Resolve some comments first.',
      )
      return { type, file: file(), line: lineOf(p, file(), line), text: text.trim() }
    case 'edit_files': {
      fields('edits')
      requireValid(
        Array.isArray(item.edits) && item.edits.length >= 1 && item.edits.length <= 40,
        'Choose 1–40 replacements.',
      )
      const edits = item.edits.map((edit: unknown) => {
        only(edit, ['file', 'before', 'after'])
        const { before, after } = edit,
          file = pathOf(p, edit.file)
        requireValid(
          typeof p.files[file] === 'string' &&
            typeof before === 'string' &&
            typeof after === 'string' &&
            Math.max(before.length, after.length) <= 30000,
          'Choose text replacements up to 30,000 characters.',
        )
        return { file, before, after }
      })
      return { type, edits }
    }
    default:
      throw Error('Unsupported project action.')
  }
}
export function proposedSource(p: Project, action: Action): Project | undefined {
  const files = { ...p.files }
  let { main, engine } = p
  switch (action.type) {
    case 'edit_files':
      for (const file of new Set(action.edits.map((e) => e.file))) {
        const source = textOf(files, file)
        const edits = action.edits.filter((e) => e.file === file)
        const review = parseReview(JSON.stringify({ note: '', edits }), source)
        files[file] = apply(source, review.edits)
      }
      break
    case 'compiler':
      engine = action.value
      break
    case 'set_main':
      main = action.file
      break
    case 'new_file':
      files[action.file] = action.text
      break
    case 'rename_file':
      files[action.name] = files[action.file]
      delete files[action.file]
      if (action.file === main) main = action.name
      break
    case 'remove_file':
      delete files[action.file]
      break
    default:
      return
  }
  const enc = new TextEncoder()
  let size = 0
  for (const v of Object.values(files)) {
    size += typeof v === 'string' ? enc.encode(v).length : v.byteLength
    requireValid(size <= 48 * 1024 * 1024, 'The project would exceed 48 MiB.')
  }
  checkReferences(p.files, files)
  return { ...p, files, main, engine, preview: undefined }
}
export function actionLabel(a: Action) {
  switch (a.type) {
    case 'zoom':
      return typeof a.value === 'number'
        ? 'Zoom to ' + a.value + '%'
        : a.value === 'fit'
          ? 'Fit width'
          : 'Zoom ' + a.value
    case 'page':
      return 'Go to page ' + a.value
    case 'open_file':
      return 'Open ' + a.file + (a.line ? ' at line ' + a.line : '')
    case 'panel':
      if (a.value === 'ai connections') return 'Open AI connections'
      return a.value === 'hide files' ? 'Hide files' : 'Show ' + a.value
    case 'build':
      return 'Build PDF'
    case 'export_pdf':
      return 'Export PDF'
    case 'export_zip':
      return 'Export source ZIP'
    case 'checkpoint':
      return 'Save checkpoint'
    case 'auto_build':
      return 'Turn auto-build ' + (a.value ? 'on' : 'off')
    case 'compiler':
      return 'Use ' + a.value
    case 'set_main':
      return 'Set main file to ' + a.file
    case 'rename_file':
      return 'Rename ' + a.file + ' to ' + a.name
    case 'rename_project':
      return 'Rename project to ' + a.name
    case 'remove_file':
      return 'Remove ' + a.file
    case 'new_file':
      return 'Create ' + a.file
    case 'comment':
      return 'Comment on ' + a.file + ' · line ' + a.line
    case 'edit_files':
      return 'Edit ' + [...new Set(a.edits.map((e) => e.file))].join(', ')
    case 'pdf_batch':
      return 'count' in a.request
        ? 'Export ' + a.request.count + ' numbered PDF ' + (a.request.count === 1 ? 'copy' : 'copies')
        : 'Export ' + a.request.variants.length + ' named PDFs'
  }
}

// Match a whole command. Never execute a phrase quoted inside a question or document.
export function localCommand(input: string) {
  const s = input
    .trim()
    .replace(/^\/|^(?:(?:can|could|would) you )?(?:please )?/i, '')
    .replace(/[.!?]+$/, '')
    .trim()
  const command = s.toLowerCase().replace(/\s+/g, ' ')
  const zoom = command.match(/^zoom(?: the pdf)? (in|out)(?: on the pdf)?$/)
  if (zoom) return { type: 'zoom', value: zoom[1] }
  const scale = command.match(/^(?:set )?(?:pdf )?zoom(?: the pdf)?(?: to)? (\d+)%?$/)
  if (scale) return { type: 'zoom', value: Number(scale[1]) }
  if (/^(fit (?:to )?(?:page )?width|reset zoom)$/.test(command)) return { type: 'zoom', value: 'fit' }
  const page = command.match(/^(?:(?:go|jump) to |show |open )?page (\d+)$/)
  if (page) return { type: 'page', value: Number(page[1]) }
  const view = command
    .replace(/^(show|open|switch to) (?:the )?/, '')
    .replace(/^sidebar$/, 'files')
    .replace(/^hide sidebar$/, 'hide files')
    .replace(/^expand (?:pdf|preview)$/, 'expand')
    .replace(/^(?:restore )?split view$/, 'split')
    .replace(/^(?:local agent|mcp)$/, 'agent')
  if (panels.includes(view as Panel) && (view !== command || command === 'hide files'))
    return { type: 'panel', value: view }
  if (/^(?:build|compile|rebuild)(?: (?:my |the )?(?:pdf|document|project|paper))?$/.test(command))
    return { type: 'build' }
  if (/^(?:export|save|download|make|create|generate) (?:a |the |my )?pdf$/.test(command))
    return { type: 'export_pdf' }
  if (/^(?:download|export) (?:the )?(?:source |project )?zip$/.test(command))
    return { type: 'export_zip' }
  const batch = command.match(
    /^(?:export|download|make|create|generate|build) (\d+|ten) (?:more )?(?:pdfs?|pdf copies|copies of (?:the |this )?pdf)(?: (?:of |from )(?:this |the )?(?:paper|document|project))?$/,
  )
  if (batch) return { type: 'pdf_batch', count: batch[1] === 'ten' ? 10 : Number(batch[1]) }
  if (/^(save|create|make) (?:a )?checkpoint$/.test(command)) return { type: 'checkpoint' }
  const auto = command.match(/^(?:turn |set )?auto[ -]?(?:build|compile) (on|off)$/)
  if (auto) return { type: 'auto_build', value: auto[1] === 'on' }
  // Keep prose such as "add an abstract to main.tex" on the model route.
  // Enclose file names containing spaces in double quotes.
  const path = s.match(
    /^(open|create|add|remove|delete|new) (?:file )?("[^"\n]+"|[^\s"]+)(?: (?:at )?line (\d+))?$/i,
  )
  const unquote = (name: string) => name.replace(/^"|"$/g, '')
  if (
    path &&
    /\.[a-z0-9]{1,6}$/i.test(unquote(path[2])) &&
    (!path[3] || path[1].toLowerCase() === 'open')
  ) {
    const type =
      path[1].toLowerCase() === 'open'
        ? 'open_file'
        : /^(remove|delete)$/i.test(path[1])
          ? 'remove_file'
          : 'new_file'
    return { type, file: unquote(path[2]), ...(path[3] ? { line: Number(path[3]) } : {}) }
  }
  const rename = s.match(/^rename (?:file )?("[^"\n]+"|[^\s"]+) to ("[^"\n]+"|[^\s"]+)$/i)
  if (rename && rename.slice(1).every((name) => /\.[a-z0-9]{1,6}$/i.test(unquote(name))))
    return { type: 'rename_file', file: unquote(rename[1]), name: unquote(rename[2]) }
  const project = s.match(/^rename (?:this |the )?project to (.+)$/i)
  if (project) return { type: 'rename_project', name: project[1] }
  const main = s.match(/^set (?:the )?main (?:file )?(?:to )?("[^"\n]+\.tex"|[^\s"]+\.tex)$/i)
  if (main) return { type: 'set_main', file: unquote(main[1]) }
  const compiler = ['pdfLaTeX', 'XeLaTeX', 'LuaLaTeX'].find((v) =>
    ['use ', 'set compiler to '].some((prefix) => command === prefix + v.toLowerCase()),
  )
  if (compiler) return { type: 'compiler', value: compiler }
}
