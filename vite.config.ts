import { slug, repositoryStats } from './scripts/repository.mjs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  define: { 'import.meta.env.VITE_LEAFSET_REPOSITORY': JSON.stringify('https://github.com/' + slug) },
  plugins: [
    react(),
    {
      name: 'leafset-stars',
      configureServer(server) {
        server.middlewares.use('/api/repository', async (_req, res) => {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(await repositoryStats()))
        })
      },
    },
  ],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.cache/**', '**/private/**'] },
  },
  build: { copyPublicDir: false },
})
