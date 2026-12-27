import assert from 'node:assert/strict'
import test from 'node:test'
import { displaceGas, geometry, rasterize, starScale } from '../src/galaxy.ts'

test('Foreground stars keep phone detail and bound large high-DPI surfaces', () => {
  assert.equal(starScale(390, 844, 3), 2)
  assert.equal(starScale(1280, 790, 1), 1)
  for (const [width, height] of [
    [1440, 900],
    [3840, 2160],
  ]) {
    const scale = starScale(width, height, 2)
    assert.ok(Math.abs(width * height * scale ** 2 - 2_000_000) < 1)
  }
})

test('The dust texture keeps one transparent column after its fade', (t) => {
  const original = globalThis.ImageData
  t.after(() => {
    if (original) globalThis.ImageData = original
    else delete globalThis.ImageData
  })
  globalThis.ImageData = class {
    constructor(width, height) {
      this.width = width
      this.height = height
      this.data = new Uint8ClampedArray(4 * width * height)
    }
  }
  const orbit = geometry(160, 96, 110)
  const { image, points } = rasterize(orbit)
  const { width, height, data } = image
  assert.ok(points.length > 0)
  assert.equal(width, Math.ceil(orbit.end + 160 * 0.155) + 1)
  for (let row = 1; row <= height; row++) {
    assert.equal(data[4 * row * width - 1], 0)
  }
})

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
