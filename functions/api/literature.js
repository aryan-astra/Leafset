import { literature, readLimitedText } from '../../scripts/literature.mjs'

const reply = (status, data) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export async function onRequest({ request }) {
  if (request.method !== 'POST') return reply(405, { error: 'Use POST.' })
  if (
    request.headers.get('origin') !== new URL(request.url).origin ||
    request.headers.get('sec-fetch-site') !== 'same-origin' ||
    request.headers.get('content-type') !== 'application/json'
  )
    return reply(403, { error: 'Search from Leafset.' })
  const invalid = () => reply(400, { error: 'Check the search terms.' })
  let data
  try {
    data = JSON.parse(await readLimitedText(request, 2048))
  } catch {
    return invalid()
  }
  if (
    !data ||
    Object.keys(data).length !== 2 ||
    !Object.hasOwn(data, 'query') ||
    !Object.hasOwn(data, 'provider')
  )
    return invalid()
  const result = await literature(data)
  return reply(result.status || 200, result)
}
