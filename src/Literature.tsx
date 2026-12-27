import { useState } from 'react'
import { Search, Plus, ExternalLink } from 'lucide-react'
import { api } from './changes'
import { demo } from './mode'
import { android, hosted } from './hosted'
import { indexFiles, type Files } from './project'
import { catalogArticles, entry, referenceFor, type Article } from './citations'

function arxiv(text: string) {
  if (/<!DOCTYPE/i.test(text)) throw Error('Invalid arXiv response.')
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.documentElement.localName !== 'feed' || doc.querySelector('parsererror'))
    throw Error('Invalid arXiv response.')
  return Array.from(doc.querySelectorAll('entry'))
    .slice(0, 6)
    .map((entry) => ({
      title: entry.querySelector('title')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      authors: Array.from(
        entry.querySelectorAll('author'),
        (author) => author.querySelector('name')?.textContent?.trim() || '',
      ),
      year: entry.querySelector('published')?.textContent?.trim().slice(0, 4) || '',
      id:
        entry
          .querySelector('id')
          ?.textContent?.trim()
          .match(/^https?:\/\/arxiv\.org\/abs\/(.+)$/i)?.[1] || '',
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
  const [selected, pick] = useState(bibs[0])
  const path = bibs.includes(selected) ? selected : bibs[0] || 'references.bib'
  const { cites } = indexFiles(files)
  async function search() {
    if (!query.trim() || busy) return
    wait(true)
    say('')
    list([])
    try {
      const terms = { query: query.trim(), provider }
      const result = demo
        ? { articles: [example] }
        : android
          ? await (await import('../scripts/literature.mjs')).literature(terms)
          : await api('literature', terms)
      if (result.error) throw Error(result.error)
      const rows: Article[] = result.xml ? arxiv(result.xml) : result.articles
      const valid = catalogArticles(rows)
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
            disabled={busy}
            onChange={(e) => {
              set(e.target.value)
              if (!demo) list([])
              say('')
            }}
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
            : hosted && !android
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
        const { key, added } = referenceFor(a, cites)
        const bib = entry(a, key)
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
                try {
                  save(path, bib)
                  say('Saved to ' + path + '. Insert the citation from References.')
                } catch (error) {
                  say((error as Error).message)
                }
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
