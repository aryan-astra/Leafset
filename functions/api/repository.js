const slug = 'aryan-astra/Leafset'
// GitHub shares the anonymous API quota across requests from the same edge.
export async function readStars(get = fetch) {
  const options = () => ({
    headers: { 'User-Agent': 'Leafset' },
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  })
  try {
    const api = await get('https://api.github.com/repos/' + slug, options())
    if (api.ok) {
      const count = (await api.json()).stargazers_count
      if (Number.isSafeInteger(count) && count >= 0) return count
    }
  } catch {
    /* The public repository page also supplies the header count. */
  }
  try {
    const page = await get('https://github.com/' + slug, options())
    if (page.ok) {
      const header = (await page.text()).match(
        /"stargazerCount":(\d+),[^{}]{0,240}"stargazersPath":"\/aryan-astra\/Leafset\/stargazers"/,
      )
      if (header && Number.isSafeInteger(Number(header[1]))) return Number(header[1])
    }
  } catch {
    /* Keep the repository link available. */
  }
  return null
}
export async function onRequestGet({ request, waitUntil }) {
  const key = new Request(new URL('/api/repository', request.url))
  const cached = await caches.default.match(key)
  if (cached) return cached
  const stars = await readStars()
  const response = Response.json(
    { slug, stars },
    { headers: { 'Cache-Control': 'public, max-age=' + (stars === null ? 60 : 600) } },
  )
  waitUntil(caches.default.put(key, response.clone()))
  return response
}
