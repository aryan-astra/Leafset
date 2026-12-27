import { execFileSync } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { assetNames, parseManifest, repo } from '../desktop/updates.mjs'

const cli = (...args) =>
  execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }).trim()

export async function publishRelease({
  env = process.env,
  gh = cli,
  dir = '.cache/release-files',
  keyPath = 'desktop/update-key.pub',
  log = console.log,
} = {}) {
  const version = env.LEAFSET_VERSION
  const tag = 'v' + version
  const sha = env.RELEASE_SHA
  if (
    !/^[a-f0-9]{40}$/.test(sha) ||
    env.GITHUB_REPOSITORY !== repo ||
    env.GITHUB_REF !== 'refs/heads/main' ||
    env.GITHUB_EVENT_NAME !== 'workflow_run'
  )
    throw Error('Only main branch release builds may publish.')

  const api = (path) => JSON.parse(gh('api', 'repos/' + repo + path))
  const current = () => api('/commits/main').sha === sha
  if (!current()) {
    log('A newer commit reached main. Skipping this release.')
    return
  }

  const manifest = parseManifest(
    await readFile(join(dir, 'Leafset-updates.json'), 'utf8'),
    await readFile(keyPath),
  )
  if (manifest.version !== version) throw Error('Version mismatch')
  const files = [...Object.values(assetNames(version)), 'Leafset-updates.json', 'SHA256SUMS.txt']
  const digests = new Map()
  for (const file of files) {
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(join(dir, file))) hash.update(chunk)
    const digest = hash.digest('hex')
    if (manifest.files[file] && digest !== manifest.files[file].sha256)
      throw Error('Digest mismatch for ' + file)
    digests.set(file, 'sha256:' + digest)
  }

  const existing = api('/git/matching-refs/tags/' + tag).find((ref) => ref.ref === 'refs/tags/' + tag)
  if (existing && api('/commits/' + tag).sha !== sha) throw Error('A different commit holds this tag')

  // Only resume a draft for this exact commit. Published releases are immutable here.
  const draft = api('/releases?per_page=100').find((release) => release.tag_name === tag)
  if (draft && (!draft.draft || draft.target_commitish !== sha))
    throw Error('Release tag already in use')
  if (!draft)
    gh(
      'release',
      'create',
      tag,
      '--repo',
      repo,
      '--draft',
      '--target',
      sha,
      '--title',
      'Leafset ' + version,
      '--notes-file',
      '.cache/release-notes.md',
    )
  for (const file of files) {
    const old = draft?.assets.find((a) => a.name === file)
    if (old?.digest === digests.get(file)) continue
    log('Uploading', file)
    gh('release', 'upload', tag, join(dir, file), '--repo', repo, ...(old ? ['--clobber'] : []))
  }
  const check = api('/releases?per_page=100').find((release) => release.tag_name === tag)
  if (
    !check?.draft ||
    check.tag_name !== tag ||
    check.target_commitish !== sha ||
    check.assets.length !== files.length ||
    files.some(
      (name) =>
        !check.assets.some(
          (a) => a.name === name && a.state === 'uploaded' && a.digest === digests.get(name),
        ),
    )
  )
    throw Error('Not all GitHub assets match. The release remains a draft.')
  if (!current()) throw Error('Main changed. The release remains a draft.')
  gh('release', 'edit', tag, '--repo', repo, '--draft=false', '--latest')
  const latest = api('/releases/latest')
  if (latest.tag_name !== tag || latest.draft || latest.prerelease || api('/commits/' + tag).sha !== sha)
    throw Error('Check the published release')
  log('Published', latest.html_url)
}

if (import.meta.main) await publishRelease()
