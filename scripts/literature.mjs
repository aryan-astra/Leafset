let nextSearch = 0
export async function literature({ query, provider }, signal) {
  if (
    typeof query !== 'string' ||
    !query.trim() ||
    query.length > 180 ||
    !['arXiv', 'Crossref'].includes(provider)
  )
    return { error: 'Check the search terms.' }
  if (Date.now() < nextSearch) return { error: 'Wait a few seconds before searching again.' }
  nextSearch = Date.now() + 3100
  const isArxiv = provider === 'arXiv'
  const url = new URL(isArxiv ? 'https://export.arxiv.org/api/query' : 'https://api.crossref.org/works')
  url.searchParams.set(
    isArxiv ? 'search_query' : 'query.bibliographic',
    isArxiv ? 'all:' + query : query,
  )
  url.searchParams.set(isArxiv ? 'max_results' : 'rows', '6')
  if (!isArxiv) url.searchParams.set('select', 'title,author,issued,DOI')
  try {
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      headers: { 'User-Agent': 'Leafset/0.1 (local bibliography search)' },
    })
    if (!response.ok) throw Error()
    const body = await response.text()
    if (body.length > 1500000) throw Error()
    if (isArxiv) return { xml: body }
    return {
      articles: JSON.parse(body).message.items.map((a) => ({
        title: a.title?.[0] || '',
        id: a.DOI || '',
        year: String(a.issued?.['date-parts']?.[0]?.[0] || ''),
        authors: (a.author || [])
          .map((n) => n.name || [n.given, n.family].filter(Boolean).join(' '))
          .filter(Boolean),
      })),
    }
  } catch {
    return { error: provider + ' is unavailable or rate limited. Try the other catalog.' }
  }
}
