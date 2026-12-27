import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assetNames, parseManifest, repo, sha256 } from '../desktop/updates.mjs'
import { publishRelease } from '../scripts/publish-release.mjs'

const version = '0.3.7'
const tag = 'v' + version
const sha = '1'.repeat(40)
const env = {
  LEAFSET_VERSION: version,
  RELEASE_SHA: sha,
  GITHUB_REF: 'refs/heads/main',
  GITHUB_REPOSITORY: repo,
  GITHUB_EVENT_NAME: 'workflow_run',
}

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'leafset-release-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, '.cache/release-files')
  await mkdir(dir, { recursive: true })
  await mkdir(join(root, 'desktop'))
  const keyPath = join(root, 'desktop/update-key.pub')
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  await writeFile(keyPath, publicKey.export({ type: 'spki', format: 'pem' }))
  for (const [target, file] of Object.entries(assetNames(version))) {
    await writeFile(join(dir, file), 'synthetic ' + target)
    if (!['android', 'web'].includes(target))
      await writeFile(join(dir, target + '.runtime'), sha256('a'))
  }
  const script = fileURLToPath(new URL('../scripts/release-files.mjs', import.meta.url))
  const assemble = () =>
    execFileSync(process.execPath, [script], {
      cwd: root,
      stdio: 'pipe',
      env: {
        ...env,
        LEAFSET_UPDATE_SIGNING_KEY: privateKey
          .export({ type: 'pkcs8', format: 'der' })
          .toString('base64'),
      },
    })
  return { env, root, dir, keyPath, publicKey, assemble, log() {} }
}

function fakeGitHub() {
  const state = { main: sha, uploads: [], releases: [], published: false }
  const gh = (cmd, action, ...args) => {
    if (cmd === 'api') {
      assert.ok(action.startsWith('repos/' + repo + '/'))
      const path = action.slice(('repos/' + repo).length)
      if (path === '/commits/main') return JSON.stringify({ sha: state.main })
      if (path === '/commits/' + tag) return JSON.stringify({ sha })
      if (path === '/git/matching-refs/tags/' + tag) return '[]'
      if (path.startsWith('/releases?')) return JSON.stringify(state.releases)
      if (path === '/releases/latest') return JSON.stringify(state.releases[0])
      assert.fail(path)
    }
    assert.equal(cmd, 'release')
    assert.equal(args[0], tag)
    if (action === 'create') {
      assert.ok(args.includes('--draft'))
      assert.equal(args[args.indexOf('--target') + 1], sha)
      state.releases.push({ draft: true, tag_name: tag, target_commitish: sha, assets: [] })
    } else if (action === 'upload') {
      const name = basename(args[1])
      state.uploads.push(name)
      const digest = 'sha256:' + sha256(readFileSync(args[1]))
      const assets = state.releases[0].assets
      const old = assets.findIndex((item) => item.name === name)
      if (old !== -1) {
        assert.ok(args.includes('--clobber'))
        assets.splice(old, 1)
      }
      assets.push({ name, state: 'uploaded', digest: state.corrupt === name ? 'wrong' : digest })
    } else if (action === 'edit') {
      assert.ok(args.includes('--draft=false'))
      state.published = true
      state.releases[0].draft = false
    } else assert.fail(action)
    return ''
  }
  return { state, gh }
}

test('all desktop runtimes must agree before signing a release with matching source', async (t) => {
  const { assemble, publicKey, dir, root } = await fixture(t)
  assemble()
  const manifest = parseManifest(await readFile(join(dir, 'Leafset-updates.json'), 'utf8'), publicKey)
  assert.equal(manifest.version, version)
  const notes = await readFile(join(root, '.cache/release-notes.md'), 'utf8')
  assert.ok(notes.includes('/tree/' + tag))
  assert.ok(notes.includes('/blob/' + tag + '/docs/apps.md'))
  assert.ok(notes.includes('/blob/' + tag + '/docs/app-notices.md'))
  for (const file of Object.values(assetNames(version))) {
    assert.equal(manifest.files[file].sha256, sha256(await readFile(join(dir, file))))
  }
  await writeFile(join(dir, 'linux-x64.runtime'), sha256('different'))
  assert.throws(assemble, /do not share one runtime/)
})

test('a partial upload stays private and a retry replaces only the failed file', async (t) => {
  const options = await fixture(t)
  options.assemble()
  const { state, gh } = fakeGitHub()
  const publish = () => publishRelease({ ...options, gh })
  state.corrupt = 'SHA256SUMS.txt'
  await assert.rejects(publish, /remains a draft/)
  assert.equal(state.published, false)
  assert.equal(state.uploads.length, 9)
  state.corrupt = undefined
  await publish()
  assert.equal(state.published, true)
  assert.deepEqual(state.uploads.slice(9), ['SHA256SUMS.txt'])
  await assert.rejects(publish, /already in use/)
})

test('PRs, stale commits and damaged local installers cannot start an upload', async (t) => {
  const options = await fixture(t)
  options.assemble()
  const { state, gh } = fakeGitHub()
  await assert.rejects(
    publishRelease({ ...options, gh, env: { ...env, GITHUB_EVENT_NAME: 'pull_request' } }),
    /Only main/,
  )
  state.main = '2'.repeat(40)
  await publishRelease({ ...options, gh })
  state.main = sha
  await writeFile(join(options.dir, assetNames(version).android), 'damaged')
  await assert.rejects(publishRelease({ ...options, gh }), /Digest mismatch/)
  assert.deepEqual(state.releases, [])
})
