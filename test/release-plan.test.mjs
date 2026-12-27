import test from 'node:test'
import assert from 'node:assert/strict'
import { availableVersion, nextVersion } from '../scripts/release-plan.mjs'

test('releases advance the patch version without source churn or Android version collisions', () => {
  assert.equal(nextVersion('0.2.0'), '0.2.0')
  assert.equal(nextVersion('0.2.0', '0.2.0'), '0.2.1')
  assert.equal(nextVersion('0.2.0', '0.2.9'), '0.2.10')
  assert.equal(nextVersion('0.2.0', '0.2.999'), '0.3.0')
  assert.equal(nextVersion('0.2.0', '1.999.999'), '2.0.0')
  assert.equal(nextVersion('1.0.0', '0.2.5'), '1.0.0')
  assert.throws(() => nextVersion('0.2.0', '2099.999.999'))
  assert.throws(() => nextVersion('0.2.0', '1.0.0-preview'))
})

test('reserved tags and interrupted releases can only resume an exact draft', () => {
  const releases = [
    { tag_name: 'v0.2.0', draft: true, target_commitish: 'older' },
    { tag_name: 'v0.2.1', draft: false, target_commitish: 'newer' },
    { tag_name: 'v0.2.2', draft: true, target_commitish: 'newer' },
  ]
  assert.equal(availableVersion('0.2.0', null, 'older', releases), '0.2.0')
  assert.equal(availableVersion('0.2.0', null, 'newer', releases), '0.2.2')
  assert.equal(availableVersion('0.2.0', '0.2.0', 'current', releases), '0.2.3')
})
