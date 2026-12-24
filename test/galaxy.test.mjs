import assert from 'node:assert/strict'
import test from 'node:test'
import { displaceGas } from '../src/galaxy.ts'

test('The gas texture moves outwards on both sides of the cursor and settles back', () => {
  const width = 101
  const blank = () => ({ width, height: width, data: new Uint8ClampedArray(width * width * 4) })
  const source = blank(),
    patch = blank()
  const center = { x: 50.5, y: 50.5 }
  const orbit = { ...center, cos: 1, sinX: 0, sinY: 0 }
  const blue = (x) => (50 * width + x) * 4 + 2
  // Two narrow filaments let us distinguish actual movement from local dimming.
  source.data[blue(42)] = source.data[blue(58)] = 200
  function peaks(weight) {
    displaceGas(source, patch, 40, weight, center, orbit)
    return Array.from({ length: 81 }, (_, i) => i + 10).filter((x) => patch.data[blue(x)] > 30)
  }
  const moved = peaks(1)
  assert.ok(moved.some((x) => x < 40) && moved.some((x) => x > 60))
  assert.ok(moved.every((x) => x < 42 || x > 58))
  assert.deepEqual(peaks(0), [42, 58])
})
