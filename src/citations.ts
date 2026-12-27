import type { Citation } from './project.ts'

export type Article = { title: string; authors: string[]; year: string; id: string; arxiv?: boolean }

const doi = /^10\.\d+\/[-A-Z0-9._();:/]+$/i
const arxiv = /^(?:\d{4}\.\d{4,5}|[A-Za-z-]+(?:\.[A-Za-z]+)?\/\d{7})(?:v[1-9]\d*)?$/

export function catalogArticles(rows: Article[]) {
  const seen = new Set<string>()
  return rows.filter((a) => {
    if (
      typeof a?.title !== 'string' ||
      !a.title.trim() ||
      !Array.isArray(a.authors) ||
      !a.authors.length ||
      !a.authors.every((name) => typeof name === 'string' && name.trim()) ||
      typeof a.year !== 'string' ||
      !/^\d{4}$/.test(a.year) ||
      typeof a.id !== 'string' ||
      !(a.arxiv ? arxiv : doi).test(a.id)
    )
      return false
    const id = a.id.toLowerCase()
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

export function referenceFor(article: Article, cites: Citation[]) {
  const id = article.id.toLowerCase()
  const existing = cites.find((c) => c.identifiers?.includes(id))
  if (existing) return { key: existing.key, added: true }

  const keys = new Set(cites.map((c) => c.key.toLowerCase()))
  const base = (article.arxiv ? 'arxiv' : 'doi') + article.id.replace(/[^A-Za-z0-9]/g, '')
  let key = base
  for (let n = 2; keys.has(key.toLowerCase()); n++) key = base + '-' + n
  return { key, added: false }
}

// Emit literal text. Even escaped unmatched braces can unbalance a BibTeX field.
const literal: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\textbraceleft{}',
  '}': '\\textbraceright{}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
}
function clean(s: string) {
  return s
    .replace(/[\\{}~^$#%&_]/g, (c) => literal[c] ?? '\\' + c)
    .replace(/[\s\x00-\x1f]+/g, ' ')
    .trim()
}

export function entry(p: Article, key: string) {
  const fields = {
    title: '{' + clean(p.title) + '}',
    author: p.authors
      .map(clean)
      .map((name) => (/\band\b/i.test(name) ? '{' + name + '}' : name))
      .join(' and '),
    year: p.year,
    ...(p.arxiv
      ? { archivePrefix: 'arXiv', eprint: p.id, howpublished: 'arXiv:' + p.id }
      : { doi: p.id, howpublished: 'doi:' + clean(p.id) }),
  }
  return (
    '@misc{' +
    key +
    ',\n' +
    Object.entries(fields)
      .map(([k, v]) => '  ' + k + ' = {' + v + '}')
      .join(',\n') +
    '\n}'
  )
}
