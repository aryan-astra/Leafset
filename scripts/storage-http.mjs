import { storageAuth } from './storage-auth.mjs'
import { localOAuth } from './local-oauth.mjs'
export async function storageHttp(req, res) {
  try {
    const { method, headers } = req
    const request = new Request('http://' + headers.host + req.url, { method, headers })
    const response = await storageAuth(request, await localOAuth(new URL(request.url).origin))
    res.statusCode = response.status
    for (const [key, value] of response.headers) if (key !== 'set-cookie') res.setHeader(key, value)
    const cookies = response.headers.getSetCookie()
    if (cookies.length) res.setHeader('Set-Cookie', cookies)
    res.end(await response.text())
  } catch {
    res.writeHead(503, { 'cache-control': 'no-store' })
    res.end()
  }
}
