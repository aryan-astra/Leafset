const slug = 'aryan-astra/Leafset'
// GitHub shares the anonymous API quota across requests from the same edge.
export async function readStars(get = fetch) {
  const options = () => ({
    headers: { 'User-Agent': 'Leafset' },
    redirect: 'manual',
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
export async function onRequestGet({ request, waitUntil, env }) {
  const key = new Request(
    new URL(
      '/api/repository?release=' + encodeURIComponent(env.CF_PAGES_COMMIT_SHA || 'local'),
      request.url,
    ),
  )
  const cached = await caches.default.match(key)
  if (cached) return cached
  let stars = await readStars()
  let asOf
  if (stars === null && env.ASSETS) {
    try {
      const snapshot = await env.ASSETS.fetch(new URL('/repository.json', request.url).href)
      if (snapshot.ok) {
        const data = await snapshot.json()
        if (
          Number.isSafeInteger(data.stars) &&
          data.stars >= 0 &&
          Number.isFinite(Date.parse(data.asOf))
        ) {
          stars = data.stars
          asOf = data.asOf
        }
      }
    } catch {
      /* A build without an available count can still link to GitHub. */
    }
  }
  const response = Response.json(
    { slug, stars, asOf },
    { headers: { 'Cache-Control': 'public, max-age=' + (stars === null || asOf ? 60 : 600) } },
  )
  waitUntil(caches.default.put(key, response.clone()))
  return response
}
