import test from 'node:test'
import assert from 'node:assert/strict'
import { nextVersion } from '../scripts/release-plan.mjs'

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
