import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { getArchive } from './prepare-core.mjs'

// Local app builds use the original runtime without the Pages size-limit patches.
const cache = resolve(import.meta.dirname, '../.cache')
const archive = join(cache, 'busytex.tar.gz')
const target = resolve(process.argv[2] ?? 'public/core')
await mkdir(cache, { recursive: true })
const scratch = await mkdtemp(join(cache, 'ci-core-'))
try {
  await getArchive(archive, scratch)
} finally {
  await rm(scratch, { recursive: true, force: true })
}
await mkdir(target, { recursive: true })
execFileSync('tar', ['-xzf', archive, '-C', target], { stdio: 'inherit' })
