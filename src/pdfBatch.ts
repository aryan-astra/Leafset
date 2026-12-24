import { zipSync } from 'fflate'
import { checkReferences } from './changes.ts'
import { isTex, safePath, type Files, type Project } from './project.ts'

export type PdfVariant = { name: string; main?: string; file?: string; before?: string; after?: string }
export type PdfBatchRequest = { count: number } | { variants: PdfVariant[] }
export const MAX_PDF_BATCH_COUNT = 25

const maxBytes = 96 * 1024 * 1024
const maxSnippetBytes = 64 * 1024
const filenameCharacters = /[\\/:*?"<>|\p{Cc}\p{Cf}\p{Cs}]/gu
const reservedName = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(?:\.|$)/i
const pdfHeader = [0x25, 0x50, 0x44, 0x46, 0x2d]

type Replacement = { file: string; start: number; end: number; after: string }
type PlannedPdf = { name: string; main: string; replacement?: Replacement }

function pdfName(input: string) {
  if (typeof input !== 'string' || input.length > 120)
    throw Error('Give each PDF an output name up to 120 characters.')
  const stem = input.normalize('NFC').replace(/\.pdf$/i, '')
  if (!stem || stem.trim() !== stem || stem.endsWith('.') || reservedName.test(stem))
    throw Error('Use a safe filename for each PDF.')
  if (stem.replace(filenameCharacters, '') !== stem) throw Error('Use a safe filename for each PDF.')
  return safePath(stem + '.pdf')
}

function textPath(files: Files, input: string, main: boolean) {
  const message = main ? 'Choose an existing .tex main file.' : 'Choose an existing text file to edit.'
  if (typeof input !== 'string') throw Error(message)
  const path = safePath(input)
  if (!Object.hasOwn(files, path) || typeof files[path] !== 'string' || (main && !isTex(path)))
    throw Error(message)
  return path
}

function variantFiles(files: Files, replacement?: Replacement): Files {
  const copy = { ...files }
  if (replacement) {
    const { file, start, end, after } = replacement
    const source = files[file] as string
    copy[file] = source.slice(0, start) + after + source.slice(end)
  }
  return copy
}

function planPdfBatch(project: Project, request: PdfBatchRequest): PlannedPdf[] {
  const countError = `Choose between 1 and ${MAX_PDF_BATCH_COUNT} PDFs.`
  if (!request || typeof request !== 'object') throw Error(countError)
  if ('count' in request) {
    if ('variants' in request) throw Error('Choose numbered copies or named variants for one export.')
    if (!Number.isInteger(request.count) || request.count < 1 || request.count > MAX_PDF_BATCH_COUNT)
      throw Error(countError)
    const main = textPath(project.files, project.main, true)
    const label = Array.from(project.name.replace(filenameCharacters, '-')).slice(0, 56).join('').trim()
    return Array.from({ length: request.count }, (_, index) => ({
      name: `${String(index + 1).padStart(2, '0')} - ${label || 'Document'}.pdf`,
      main,
    }))
  }

  const { variants } = request
  if (!Array.isArray(variants) || variants.length < 1 || variants.length > MAX_PDF_BATCH_COUNT)
    throw Error(countError)
  const names = new Set<string>()
  const encoder = new TextEncoder()
  return Array.from(variants, (variant) => {
    if (!variant || typeof variant !== 'object') throw Error('Specify each PDF variant.')
    const name = pdfName(variant.name)
    const key = name.toLowerCase()
    if (names.has(key)) throw Error(`Duplicate PDF name: ${name}`)
    names.add(key)

    const main = textPath(project.files, variant.main === undefined ? project.main : variant.main, true)
    const { file, before, after } = variant
    if (file === undefined && before === undefined && after === undefined) return { name, main }
    if (typeof file !== 'string' || typeof before !== 'string' || typeof after !== 'string')
      throw Error(`Specify a file and exact before and after text for ${name}.`)
    if (
      [before, after].some(
        (s) => s.length > maxSnippetBytes || encoder.encode(s).length > maxSnippetBytes,
      )
    )
      throw Error(`Keep each replacement snippet within 64 KiB for ${name}.`)
    if (!before.trim() || before === after)
      throw Error(`Specify a nonempty passage to change for ${name}.`)

    const path = textPath(project.files, file, false)
    const source = project.files[path] as string
    const start = source.indexOf(before)
    if (start < 0 || start !== source.lastIndexOf(before))
      throw Error(`The replacement for ${name} must match exactly once in ${path}.`)

    const replacement = { file: path, start, end: start + before.length, after }
    checkReferences(project.files, variantFiles(project.files, replacement))
    return { name, main, replacement }
  })
}

export function validatePdfBatch(project: Project, request: PdfBatchRequest) {
  planPdfBatch(project, request)
}

export async function pdfBatch(
  project: Project,
  request: PdfBatchRequest,
  compile: (project: Project) => Promise<Uint8Array>,
  signal: AbortSignal,
  progress: (done: number, total: number) => void,
): Promise<Uint8Array> {
  signal.throwIfAborted()
  const plan = planPdfBatch(project, request)
  const copies = 'count' in request
  const entries: [string, Uint8Array][] = []
  let pdf: Uint8Array | undefined
  let totalBytes = 0
  const sizeError = 'Keep the PDF batch within 96 MiB.'

  progress(0, plan.length)
  for (const item of plan) {
    signal.throwIfAborted()
    if (!copies || !pdf) {
      const candidate = {
        ...project,
        main: item.main,
        files: variantFiles(project.files, item.replacement),
      }
      try {
        pdf = await compile(candidate)
      } catch (error) {
        signal.throwIfAborted()
        throw error
      }
      signal.throwIfAborted()
      if (!(pdf instanceof Uint8Array) || !pdfHeader.every((byte, index) => pdf?.[index] === byte))
        throw Error(`The compiler did not return a PDF for ${item.name}.`)
    }
    totalBytes += pdf.byteLength
    if (totalBytes > maxBytes) throw Error(sizeError)
    entries.push([item.name, pdf])
    if (!copies) progress(entries.length, plan.length)
  }
  if (copies) progress(entries.length, plan.length)
  signal.throwIfAborted()
  const archive = zipSync(Object.fromEntries(entries), { level: 0 })
  if (archive.byteLength > maxBytes) throw Error(sizeError)
  return archive
}
