const slug = 'aryan-astra/Leafset'
export async function onRequestGet({ request, waitUntil }) {
  const key = new Request(new URL('/api/repository', request.url))
  const cached = await caches.default.match(key)
  if (cached) return cached
  let stars = null
  try {
    const result = await fetch('https://api.github.com/repos/' + slug, {
      headers: { 'User-Agent': 'Leafset' },
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    })
    if (result.ok) {
      const count = (await result.json()).stargazers_count
      if (Number.isSafeInteger(count) && count >= 0) stars = count
    }
  } catch {
    /* GitHub can be temporarily unavailable. */
  }
  const response = Response.json(
    { slug, stars },
    { headers: { 'Cache-Control': 'public, max-age=' + (stars === null ? 60 : 600) } },
  )
  waitUntil(caches.default.put(key, response.clone()))
  return response
}
