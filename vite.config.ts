import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function repository() {
  if (process.env.VITE_LEAFSET_REPOSITORY) return process.env.VITE_LEAFSET_REPOSITORY
  try {
    const origin = execFileSync('git', ['remote', 'get-url', 'origin'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    }).trim()
    const path = origin.match(
      /^(?:git@github\.com:|https:\/\/github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?$/i,
    )
    if (path) return 'https://github.com/' + path[1]
  } catch {
    /* Private local pilot with no remote. */
  }
  return ''
}
export default defineConfig({
  define: { 'import.meta.env.VITE_LEAFSET_REPOSITORY': JSON.stringify(repository()) },
  plugins: [react()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.cache/**', '**/private/**'] },
  },
  build: { copyPublicDir: false },
})
