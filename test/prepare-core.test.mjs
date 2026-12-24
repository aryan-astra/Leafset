import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBusyTexAssetFetch } from '../scripts/prepare-core.mjs'

const workerUrl = 'https://example.test/core/busytex/busytex_worker.js'
const manifest = {
  'busytex.wasm': {
    type: 'application/wasm',
    size: 8,
    parts: [
      ['parts/runtime.0.bin', 5],
      ['parts/runtime.1.bin', 3],
    ],
  },
}

test('the hosted worker feeds ordered, same-origin parts to WebAssembly.compileStreaming', async () => {
  const requested = []
  const fetchAsset = createBusyTexAssetFetch(manifest, workerUrl, async (url, options) => {
    assert.equal(options.redirect, 'error')
    requested.push(url.href)
    const data = requested.length === 1 ? [0, 97, 115, 109, 1] : [0, 0, 0]
    return new Response(Uint8Array.from(data))
  })
  const response = await fetchAsset('/core/busytex/busytex.wasm')
  assert.equal(response.headers.get('Content-Length'), '8')
  assert.ok((await WebAssembly.compileStreaming(response)) instanceof WebAssembly.Module)
  assert.deepEqual(requested, [
    'https://example.test/core/busytex/parts/runtime.0.bin',
    'https://example.test/core/busytex/parts/runtime.1.bin',
  ])
})

test('unexpected compiler URLs, truncated files and missing parts fail closed', async () => {
  const truncated = createBusyTexAssetFetch(manifest, workerUrl, async () => new Response('oops'))
  const missing = createBusyTexAssetFetch(
    manifest,
    workerUrl,
    async () => new Response(null, { status: 404 }),
  )
  await assert.rejects(missing('https://elsewhere.test/core/busytex/busytex.wasm'), /No BusyTeX parts/)
  await assert.rejects((await missing('busytex.wasm')).arrayBuffer(), /HTTP 404/)
  await assert.rejects((await truncated('busytex.wasm')).arrayBuffer(), /wrong size/)
})
