import { appendFile, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { parts, repo } from '../desktop/updates.mjs'

export function nextVersion(baseline, previous) {
  if (!previous || parts(baseline) > parts(previous)) return baseline
  const n = parts(previous) + 1
  const version = [Math.floor(n / 1000000), Math.floor(n / 1000) % 1000, n % 1000].join('.')
  parts(version)
  return version
}

// A change to main during an upload can strand a draft. Preserve it for
// inspection and never let it block the next main build or reuse its tag.
export function availableVersion(baseline, previous, sha, releases) {
  let version = nextVersion(baseline, previous)
  while (
    releases.some((r) => r.tag_name === 'v' + version && (!r.draft || r.target_commitish !== sha))
  ) {
    version = nextVersion(baseline, version)
  }
  return version
}

async function github(path) {
  const result = await fetch('https://api.github.com/repos/' + repo + path, {
    headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN, 'User-Agent': 'Leafset-releases' },
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  })
  if (result.status === 404 && path === '/releases/latest') return null
  if (!result.ok) throw Error('GitHub returned HTTP ' + result.status)
  return result.json()
}

if (import.meta.main) {
  const baseline = JSON.parse(await readFile('package.json')).version
  parts(baseline)
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const pull = process.env.GITHUB_EVENT_NAME === 'pull_request'
  let version = baseline
  let skip = false
  if (!pull) {
    if (process.env.GITHUB_REPOSITORY !== repo || process.env.GITHUB_REF !== 'refs/heads/main')
      throw Error('Releases only run on the upstream main branch.')
    const current = await github('/commits/main')
    const latest = await github('/releases/latest')
    const previous = latest?.tag_name?.replace(/^v/, '')
    version = availableVersion(baseline, previous, sha, await github('/releases?per_page=100'))
    skip = current.sha !== sha || !!(latest && (await github('/commits/' + latest.tag_name)).sha === sha)
  }
  console.log(skip ? 'No new release for this commit.' : 'Building Leafset ' + version + ' at ' + sha)
  await appendFile(
    process.env.GITHUB_OUTPUT,
    ['sha=' + sha, 'version=' + version, 'skip=' + skip, 'publish=' + (!pull && !skip), ''].join('\n'),
  )
}
