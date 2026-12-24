import { type Files, indexFiles } from './project.ts'
export type Edit = { before: string; after: string }
export type Review = { note: string; edits: Edit[] }
export function parseReview(text: string, target: string): Review {
  const obj = JSON.parse(
    text
      .trim()
      .replace(/^```(?:json)?\s*/, '')
      .replace(/\s*```$/, ''),
  )
  if (typeof obj?.note !== 'string' || !Array.isArray(obj.edits) || obj.edits.length > 80)
    throw Error('Unexpected response. No edits applied.')
  const spans: [number, number][] = []
  for (const e of obj.edits) {
    if (
      !e ||
      typeof e.before !== 'string' ||
      !e.before.trim() ||
      typeof e.after !== 'string' ||
      e.before === e.after
    )
      throw Error('Invalid replacement. No edits applied.')
    const start = target.indexOf(e.before),
      end = start + e.before.length
    if (
      start < 0 ||
      target.lastIndexOf(e.before) !== start ||
      spans.some(([a, b]) => start < b && end > a)
    )
      throw Error('The change did not match one unique passage. Select a smaller section.')
    spans.push([start, end])
  }
  return { note: obj.note, edits: obj.edits }
}
export function apply(target: string, edits: Edit[]) {
  const order = edits.map((e) => ({ ...e, at: target.indexOf(e.before) })).sort((a, b) => b.at - a.at)
  for (const e of order) target = target.slice(0, e.at) + e.after + target.slice(e.at + e.before.length)
  return target
}
export function caution(edits: Edit[]) {
  const check = (text: string) =>
    JSON.stringify(
      text.match(
        /\\begin\{(equation\*?|align\*?|math|displaymath|gather\*?)\}[\s\S]*?\\end\{\1\}|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\\(?:\w*cite\w*|label|ref|eqref|includegraphics|input|include|bibliography|usepackage|documentclass|begin|end)\*?(?:\[[^\]]*\])*\{[^}]*\}|\\[a-zA-Z@]+|\$[^$]+\$|\d+(?:[.,]\d+)*/g,
      ) || [],
    )
  return edits.some((e) => check(e.before) !== check(e.after))
}
// TeX can produce a PDF with [?] for an unknown citation. Check before building.
export function checkReferences(base: Files, candidate: Files) {
  const original = indexFiles(base)
  const next = indexFiles(candidate)
  if (
    next.missing.some((k) => !original.missing.includes(k)) ||
    next.duplicates.some((k) => !original.duplicates.includes(k))
  ) {
    throw Error(
      'The suggested edit introduced an unresolved or duplicated citation. Check the bibliography.',
    )
  }
}
export function contextFor(files: Files, file: string, prompt: string, target: string, offset?: number) {
  const { outline, cites } = indexFiles(files)
  const source = String(files[file] ?? '')
  const start = offset ?? source.indexOf(target)
  const surrounding =
    start < 0
      ? undefined
      : {
          before: source.slice(Math.max(0, start - 1400), start),
          after: source.slice(start + target.length, start + target.length + 1400),
        }
  const structure = Object.entries(files)
    .flatMap(([path, text]) => {
      if (typeof text !== 'string' || !/\.tex$/i.test(path)) return []
      const parts = text.match(
        /\\(?:begin\{(?:equation\*?|align\*?|figure\*?)\}[\s\S]{0,900}?\\end\{(?:equation\*?|align\*?|figure\*?)\}|(?:includegraphics|caption|label|ref|input|title|bibliography)(?:\[[^\]]*\])?\{[^}]{1,220}\})/g,
      )
      return parts?.slice(0, 16).map((item) => ({ path, item })) || []
    })
    .slice(0, 18)
  const words = new Set((prompt + ' ' + target.slice(0, 400)).toLowerCase().match(/[\p{L}]{4,}/gu))
  const relevant = (s: string) => [...words].some((w) => s.toLowerCase().includes(w))
  const excerpts = Object.entries(files)
    .filter(
      ([name, v]) => name !== file && typeof v === 'string' && /\.(tex|sty|txt|md|cls)$/i.test(name),
    )
    .flatMap(([name, v]) =>
      String(v)
        .split(/\n\s*\n/)
        .filter(relevant)
        .slice(0, 2)
        .map((s) => name + ': ' + s.slice(0, 750)),
    )
    .slice(0, 5)
  return {
    surrounding,
    structure,
    files: Object.keys(files).slice(0, 65),
    outline: outline.slice(0, 40),
    citations: cites.filter((c) => relevant(c.title + ' ' + c.key)).slice(0, 15),
    excerpts,
  }
}
export async function api(route: string, body: unknown = {}, signal?: AbortSignal) {
  if (import.meta.env?.DEV && (await import('./mode')).demo)
    return (await import('./demo')).simulate(route, body)
  const res = await fetch('/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json'))
    throw Error('ChatGPT requires the local Leafset server. You can still edit and build offline.')
  const data = await res.json()
  if (data.error) throw Error(data.error)
  return data
}
