// Bound both incoming queries and catalog responses, including chunked transfers.
export async function readLimitedText(message, limit) {
  if (!message.body || Number(message.headers.get('content-length')) > limit) throw Error()
  const reader = message.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    limit -= value.byteLength
    if (limit < 0) {
      await reader.cancel()
      throw Error()
    }
    text += decoder.decode(value, { stream: true })
  }
}

const text = (value) => (typeof value === 'string' ? value.trim() : '')

function crossrefArticle(item) {
  const title = Array.isArray(item?.title) && text(item.title[0])
  const id = text(item?.DOI)
  const year = item?.issued?.['date-parts']?.[0]?.[0]
  if (!title || !id || !Number.isInteger(year) || !Array.isArray(item.author)) return
  const authors = item.author.map(
    (n) => text(n?.name) || [text(n?.given), text(n?.family)].filter(Boolean).join(' '),
  )
  // A missing contributor should disqualify the record, not change its attribution.
  if (authors.length && authors.every(Boolean)) return { title, id, year: String(year), authors }
}

let nextSearch = 0
export async function literature({ query, provider }, signal) {
  if (
    typeof query !== 'string' ||
    !query.trim() ||
    query.length > 180 ||
    !['arXiv', 'Crossref'].includes(provider)
  )
    return { status: 400, error: 'Check the search terms.' }
  if (Date.now() < nextSearch)
    return { status: 429, error: 'Wait a few seconds before searching again.' }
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
    const timeout = AbortSignal.timeout(15000)
    const response = await fetch(url, {
      // Workers supports manual redirects. Reject 3xx below without forwarding the query.
      redirect: 'manual',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: typeof window === 'undefined' ? { 'User-Agent': 'Leafset (bibliography search)' } : {},
    })
    if (!response.ok) throw Error()
    const body = await readLimitedText(response, 1500000)
    if (isArxiv) return { xml: body }
    return {
      articles: JSON.parse(body).message.items.slice(0, 6).map(crossrefArticle).filter(Boolean),
    }
  } catch {
    return { status: 502, error: provider + ' is unavailable or rate limited. Try the other catalog.' }
  }
}
