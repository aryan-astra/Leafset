import { feedbackBodyLimit, validateFeedback } from '../functions/api/feedback.js'
import { readLimitedText } from './literature.mjs'

const origin = 'https://leafset.pages.dev'

// The server has already checked the loopback host, session, origin, method and JSON type.
export async function feedbackProxy(req, signal) {
  if (req.headers['x-leafset'] !== 'feedback' || req.headers['sec-fetch-site'] !== 'same-origin')
    return 403
  if (Number(req.headers['content-length']) > feedbackBodyLimit) return 400
  let data
  try {
    const chunks = []
    let bytes = 0
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length
      if (bytes > feedbackBodyLimit) {
        req.resume()
        return 400
      }
      chunks.push(chunk)
    }
    data = validateFeedback(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  } catch {
    return 400
  }
  if (!data) return 400
  try {
    const response = await fetch(origin + '/api/feedback', {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      headers: {
        origin,
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
        'x-leafset': 'feedback',
      },
      body: JSON.stringify(data),
    })
    if (!response.ok) {
      await response.body?.cancel()
      return response.status >= 400 ? response.status : 502
    }
    return JSON.parse(await readLimitedText(response, 1024))?.ok === true ? response.status : 502
  } catch {
    return 502
  }
}
