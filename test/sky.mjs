import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome' })
const origin = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
try {
  for (const width of [1280, 390]) {
    const narrow = width < 500
    const page = await browser.newPage({
      viewport: { width, height: 790 },
      hasTouch: narrow,
      isMobile: narrow,
      deviceScaleFactor: narrow ? 2 : 1,
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/api/session', (route) =>
      route.fulfill({ json: { status: 'disconnected', sharing: false } }),
    )
    await page.route('**/api/repository', (route) => route.fulfill({ json: { stars: 0 } }))
    await page.addInitScript(() => {
      window.skyPaint = { bursts: [], clips: 0, frames: 0 }
      const { translate, rotate, drawImage, clip, clearRect } = CanvasRenderingContext2D.prototype
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas.matches('.sky canvas:first-child')) window.skyPaint.frames++
        return clearRect.apply(this, args)
      }
      CanvasRenderingContext2D.prototype.translate = function (x, y) {
        if (this.canvas.matches('.sky canvas:nth-child(2)')) this.burstOrigin = [x, y]
        return translate.call(this, x, y)
      }
      CanvasRenderingContext2D.prototype.rotate = function (angle) {
        if (this.canvas.matches('.sky canvas:nth-child(2)')) this.burstAngle = angle
        return rotate.call(this, angle)
      }
      CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) {
        if (this.canvas.matches('.sky canvas:nth-child(2)') && this.burstAngle) {
          window.skyPaint.shell = { source, matrix: this.getTransform() }
          window.skyPaint.bursts.push({
            x: this.burstOrigin[0],
            y: this.burstOrigin[1],
            angle: this.burstAngle,
          })
        }
        return drawImage.call(this, source, ...rest)
      }
      CanvasRenderingContext2D.prototype.clip = function (...args) {
        if (this.canvas.matches('.sky canvas:first-child')) window.skyPaint.clips++
        return clip.call(this, ...args)
      }
    })
    await page.goto(origin)
    await page.locator('.sky.lit').waitFor()
    await page
      .locator('.sky')
      .evaluate((sky) => sky.getAnimations().forEach((animation) => animation.finish()))
    const click = (x, y) => (narrow ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
    const x = Math.floor(width * 0.26)
    const y = 350
    async function clearedCore() {
      const baseline = await page.evaluate(() => {
        const ctx = document.querySelector('.sky canvas:nth-child(2)').getContext('2d')
        const density = (x, y) =>
          ctx
            .getImageData(x - 9, y - 9, 18, 18)
            .data.reduce((total, value, i) => total + (i % 4 === 3 ? value : 0), 0)
        let best = { x: 0, y: 0, light: 0 }
        for (let y = 100; y < 260; y += 24) {
          for (let x = 90; x < 340; x += 24) {
            const light = density(x, y)
            if (light > best.light) best = { x, y, light }
          }
        }
        return best
      })
      assert.ok(baseline.light > 0)
      await page.mouse.move(baseline.x, baseline.y)
      await page.waitForFunction(
        ({ x, y, light }) => {
          const ctx = document.querySelector('.sky canvas:nth-child(2)').getContext('2d')
          const core = ctx
            .getImageData(x - 9, y - 9, 18, 18)
            .data.reduce((total, value, i) => total + (i % 4 === 3 ? value : 0), 0)
          return core < light * 0.25
        },
        baseline,
        { timeout: 2000 },
      )
    }
    async function partGalaxy() {
      // Measure the blue gas on the first canvas independently of the white foreground stars.
      const blueAt = (x, y) =>
        page
          .locator('.sky canvas')
          .first()
          .evaluate(
            (canvas, [x, y]) => {
              const dx = Math.round((x * canvas.width) / canvas.clientWidth)
              const dy = Math.round((y * canvas.height) / canvas.clientHeight)
              const { data } = canvas.getContext('2d').getImageData(dx - 10, dy - 10, 20, 20)
              let light = 0
              for (let i = 0; i < data.length; i += 4) light += Math.max(0, data[i + 2] - data[i])
              return light / 400
            },
            [x, y],
          )
      const here = [192, 112],
        there = [251, 256]
      const start = await blueAt(...here)
      assert.ok(start > 10, 'Test point must be inside the blue dust lane')
      await page.mouse.move(...here)
      await page.waitForTimeout(560)
      const parted = await blueAt(...here)
      assert.ok(
        parted < start * 0.54,
        'Expected the galaxy to part around the pointer: ' + parted + ' / ' + start,
      )
      const next = await blueAt(...there)
      await page.mouse.move(...there, { steps: 8 })
      await page.waitForTimeout(480)
      assert.ok((await blueAt(...here)) > start * 0.62, 'The first area must fill in behind the pointer')
      assert.ok((await blueAt(...there)) < next * 0.54, 'The gas must also move at the next position')
      if (process.env.LEAFSET_SHOTS) await page.screenshot({ path: '.cache/sky-gas.png' })
    }
    async function shellShape() {
      return page.evaluate(() => {
        // Measure the gas in the shell's own coordinates, independent of screen drift and age.
        const { source, matrix } = window.skyPaint.shell
        const size = source.width
        const { data } = source.getContext('2d').getImageData(0, 0, size, size)
        let total = 0,
          sum = 0,
          square = 0
        for (let i = 0; i < size * size; i++) {
          const x =
            ((i % size) + 0.5 - size / 2) * matrix.a + (Math.floor(i / size) + 0.5 - size / 2) * matrix.c
          const light = data[4 * i + 3] * (data[4 * i] + data[4 * i + 2])
          total += light
          sum += light * x
          square += light * x * x
        }
        return { center: sum / total, spread: Math.sqrt(square / total - (sum / total) ** 2) }
      })
    }
    if (!narrow) {
      await clearedCore()
      await partGalaxy()
    }
    await click(x, y)
    await page.waitForFunction(
      ({ x, y }) =>
        window.skyPaint.bursts.some((point) => Math.abs(point.x - x) < 1 && Math.abs(point.y - y) < 2),
      { x, y },
    )
    if (process.env.LEAFSET_SHOTS) {
      await page.waitForTimeout(150)
      await page.screenshot({ path: `.cache/sky-click-${width}.png` })
    }
    if (!narrow) {
      const first = await shellShape()
      await page.waitForTimeout(320)
      const still = await shellShape()
      await page.mouse.move(x + 15, y)
      await page.waitForTimeout(270)
      const right = await shellShape()
      await page.mouse.move(x - 20, y)
      await page.waitForTimeout(245)
      const left = await shellShape()
      await page.mouse.move(x + 175, y)
      await page.waitForTimeout(180)
      const away = await shellShape()
      assert.ok(
        Math.abs(first.center - still.center) < 0.01,
        'A resting cursor must leave ignition alone',
      )
      assert.ok(
        right.center < still.center && left.center > still.center,
        'The plume must part away from the moving cursor',
      )
      assert.ok(
        Math.max(Math.abs(right.spread - still.spread), Math.abs(left.spread - still.spread)) > 0.02,
        'The shape of the shell must change',
      )
      assert.ok(
        Math.abs(away.center - still.center) < 0.01 && Math.abs(away.spread - still.spread) < 0.01,
        'The original profile must return once the cursor leaves',
      )
    }
    await click(x + 36, y + 50)
    await page.waitForFunction(
      () => new Set(window.skyPaint.bursts.map((point) => point.angle)).size === 2,
    )
    if (!narrow) {
      await page.mouse.move(x, y)
      await page.waitForFunction(() => window.skyPaint.clips > 3)
      const repulsion = await page.evaluate(() => window.skyPaint.clips)
      await page.locator('html').dispatchEvent('pointerleave')
      await page.waitForTimeout(900)
      const settled = await page.evaluate(() => window.skyPaint.clips)
      assert.ok(settled > repulsion)
      await page.waitForTimeout(150)
      assert.equal(await page.evaluate(() => window.skyPaint.clips), settled)
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForTimeout(100)
    const still = await page.evaluate(() => {
      window.skyPaint.bursts = []
      return window.skyPaint.frames
    })
    await click(x, y)
    await page.waitForTimeout(250)
    assert.deepEqual(await page.evaluate(() => window.skyPaint.bursts), [])
    assert.equal(await page.evaluate(() => window.skyPaint.frames), still)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.waitForFunction((count) => window.skyPaint.frames > count + 1, still)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log(
    'Click and touch novas, delayed shell bending, star and gas displacement and reduced motion passed',
  )
} finally {
  await browser.close()
}
