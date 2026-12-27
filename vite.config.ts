import { readFileSync } from 'node:fs'
import { storageHttp } from './scripts/storage-http.mjs'
import { brandFiles } from './scripts/brand-files.mjs'
import { slug, repositoryStats } from './scripts/repository.mjs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  define: { 'import.meta.env.VITE_LEAFSET_REPOSITORY': JSON.stringify('https://github.com/' + slug) },
  plugins: [
    react(),
    {
      name: 'leafset-brand',
      generateBundle() {
        for (const fileName of brandFiles) {
          const source = readFileSync(new URL('./public/' + fileName, import.meta.url))
          this.emitFile({ type: 'asset', fileName, source })
        }
      },
    },
    {
      name: 'leafset-stars',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url?.startsWith('/api/storage/') || req.url?.startsWith('/api/auth/claude/'))
            return storageHttp(req, res)
          next()
        })
        server.middlewares.use('/api/repository', async (_req, res) => {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(await repositoryStats()))
        })
      },
    },
  ],
  server: {
    // Build tools rename large temporary trees. Watching them can lock the
    // directory on Windows and reload an editor during an unrelated build.
    watch: {
      ignored: ['**/.cache/**', '**/android/**/build/**', '**/android/.gradle/**', '**/film/out/**'],
    },
    fs: {
      deny: [
        '.env',
        '.env.*',
        '.dev.vars*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/.cache/**',
        '**/private/**',
        '**/client_secret*.json',
        '**/google-drive.json',
        '**/oauth.env',
      ],
    },
  },
  // Keep hashed editor chunks available to local Projects tabs across a rebuild.
  // The Pages build explicitly requests an empty output directory.
  build: { copyPublicDir: false, emptyOutDir: false },
})
