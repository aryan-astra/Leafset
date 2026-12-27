import { storageAuth } from './storage-auth.mjs'
import { localOAuth } from './local-oauth.mjs'
export async function storageHttp(req, res, configDir) {
  try {
    const { method, headers } = req
    const request = new Request('http://' + headers.host + req.url, { method, headers })
    const config = await localOAuth(new URL(request.url).origin, configDir ? {} : process.env, configDir)
    const response = await storageAuth(request, config)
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
