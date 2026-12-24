import { useState } from 'react'
import { Search, Plus, ExternalLink } from 'lucide-react'
import { api } from './changes'
import { demo } from './mode'
import { hosted } from './hosted'
import { indexFiles, type Files } from './project'

type Article = { title: string; authors: string[]; year: string; id: string; arxiv?: boolean }
function arxiv(text: string) {
  if (/<!DOCTYPE/i.test(text)) throw Error('Invalid arXiv response.')
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.documentElement.localName !== 'feed' || doc.querySelector('parsererror'))
    throw Error('Invalid arXiv response.')
  return Array.from(doc.querySelectorAll('entry'))
    .slice(0, 6)
    .map((entry) => ({
      title: entry.querySelector('title')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      authors: Array.from(entry.querySelectorAll('author name'), (n) => n.textContent || ''),
      year: entry.querySelector('published')?.textContent?.slice(0, 4) || '',
      id: entry.querySelector('id')?.textContent?.split('/abs/')[1] || '',
      arxiv: true,
    }))
}
const example: Article = {
  title: 'Attention Is All You Need',
  authors: [
    'Ashish Vaswani',
    'Noam Shazeer',
    'Niki Parmar',
    'Jakob Uszkoreit',
    'Llion Jones',
    'Aidan N. Gomez',
    'Lukasz Kaiser',
    'Illia Polosukhin',
  ],
  id: '1706.03762',
  year: '2017',
  arxiv: true,
}
const clean = (s: string) =>
  s
    .replace(/[\\{}~^]/g, ' ')
    .replace(/[$#%&_]/g, (c) => '\\' + c)
    .replace(/\s+/g, ' ')
    .trim()
function entry(p: Article, key: string) {
  const fields = {
    title: '{' + clean(p.title) + '}',
    author: p.authors.map(clean).join(' and '),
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
type SearchProps = {
  files: Files
  seed: string
  save: (path: string, bib: string) => void
}
export function Literature({ files, seed, save }: SearchProps) {
  const [query, set] = useState(seed.slice(0, 180))
  const [provider, choose] = useState('Crossref')
  const [articles, list] = useState<Article[]>(demo ? [example] : [])
  const [busy, wait] = useState(false)
  const [message, say] = useState('')
  const bibs = Object.keys(files).filter(
    (path) => /\.bib$/i.test(path) && typeof files[path] === 'string',
  )
  const [path, pick] = useState(bibs[0] || 'references.bib')
  const { cites } = indexFiles(files)
  async function search() {
    if (!query.trim() || busy) return
    wait(true)
    say('')
    list([])
    try {
      const result = demo
        ? { articles: [example] }
        : await api('literature', { query: query.trim(), provider })
      const rows: Article[] = result.xml ? arxiv(result.xml) : result.articles
      const valid = rows.filter(
        (a) =>
          typeof a.title === 'string' &&
          a.title.trim() &&
          Array.isArray(a.authors) &&
          a.authors.length &&
          a.authors.every((name) => typeof name === 'string' && name.trim()) &&
          /^\d{4}$/.test(a.year) &&
          typeof a.id === 'string' &&
          (a.arxiv ? /^[\w.-]+(?:\/\d+)?$/ : /^10\.\d+\/[-A-Z0-9._();:/]+$/i).test(a.id),
      )
      list(valid)
      if (!valid.length) say('No complete records found. Try another title or source.')
    } catch (e) {
      say((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void search()
        }}
      >
        <label>
          Search literature
          <input
            aria-label="Literature query"
            maxLength={180}
            value={query}
            onChange={(e) => set(e.target.value)}
            placeholder="Title, author or keywords"
          />
        </label>
        <div className="row">
          <select
            className="fill"
            aria-label="Catalog"
            value={provider}
            disabled={busy || !!demo}
            onChange={(e) => {
              choose(e.target.value)
              list([])
              say('')
            }}
          >
            {demo ? (
              <option>Sample record</option>
            ) : (
              <>
                <option>Crossref</option>
                <option>arXiv</option>
              </>
            )}
          </select>
          <button className="primary" disabled={busy || !query.trim()}>
            <Search />
            {busy ? 'Searching…' : 'Search'}
          </button>
        </div>
        <small>
          {demo
            ? 'Preview uses one offline example.'
            : hosted
              ? 'Search sends your query through Leafset to ' + provider + '.'
              : 'Only your search terms go to ' + provider + ' when you press Search.'}
        </small>
      </form>
      {message && <p role="status">{message}</p>}
      {message && !articles.length && (
        <div className="row">
          <a href="https://search.crossref.org/" target="_blank" rel="noreferrer">
            Search Crossref <ExternalLink />
          </a>
          <a href="https://arxiv.org/search/" target="_blank" rel="noreferrer">
            Search arXiv <ExternalLink />
          </a>
        </div>
      )}
      {!!articles.length && (
        <label>
          Save bibliography entries to
          <select value={path} onChange={(e) => pick(e.target.value)}>
            {(bibs.length ? bibs : [path]).map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
      )}
      {articles.map((a) => {
        const key = (a.arxiv ? 'arxiv' : 'doi') + a.id.replace(/[^A-Za-z0-9]/g, '')
        const bib = entry(a, key)
        const added =
          cites.some((c) => c.key === key) || bibs.some((f) => String(files[f]).includes(a.id))
        return (
          <div className="record" key={a.id}>
            <a
              target="_blank"
              rel="noreferrer"
              href={(a.arxiv ? 'https://arxiv.org/abs/' : 'https://doi.org/') + a.id}
            >
              {a.title} <ExternalLink />
            </a>
            <p>
              {a.authors.slice(0, 3).join(', ')}
              {a.authors.length > 3 ? ' et al.' : ''} ({a.year})
            </p>
            <details>
              <summary>Review BibTeX</summary>
              <pre>{bib}</pre>
            </details>
            <button
              className="outline"
              disabled={added}
              onClick={() => {
                save(path, bib)
                say('Saved to ' + path + '. Insert the citation from References.')
              }}
            >
              <Plus />
              {added ? 'In project' : 'Add reference'}
            </button>
          </div>
        )
      })}
    </>
  )
}
