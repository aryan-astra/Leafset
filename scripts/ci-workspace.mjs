import { createServer } from 'vite'

// Use the pinned Playwright shell and a loopback server with no account handlers or .env.
process.env.CI = 'true'
await import('../test/storage-catalog.mjs')
const server = await createServer({
  configFile: false,
  envDir: false,
  cacheDir: '.cache/vite-workspace-test',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
try {
  await server.listen()
  const { port } = new URL(server.resolvedUrls.local[0])
  process.env.LEAFSET_DEV_PORT = process.env.LEAFSET_PORT = port
  // Each test owns a separate temporary browser. Run serially to limit peak memory.
  await import('../test/storage-durability.mjs')
  await import('../test/storage-autosave.mjs')
  await import('../test/startup.mjs')
  await import('../test/workspace-files.mjs')
  await import('../test/workspace-navigation.mjs')
  await import('../test/folder-sync.mjs')
  await import('../test/devices-library.mjs')
} finally {
  await server.close()
}
