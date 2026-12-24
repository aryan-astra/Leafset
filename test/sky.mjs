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
    await page.addInitScript(() => {
      window.skyPaint = { bursts: [], clips: 0 }
      const { translate, rotate, drawImage, clip } = CanvasRenderingContext2D.prototype
      CanvasRenderingContext2D.prototype.translate = function (x, y) {
        if (this.canvas.matches('.sky canvas:nth-child(2)')) this.burstOrigin = [x, y]
        return translate.call(this, x, y)
      }
      CanvasRenderingContext2D.prototype.rotate = function (angle) {
        if (this.canvas.matches('.sky canvas:nth-child(2)')) this.burstAngle = angle
        return rotate.call(this, angle)
      }
      CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) {
        if (this.canvas.matches('.sky canvas:nth-child(2)') && source.width === 86) {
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
    if (!narrow) await clearedCore()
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
    await page.evaluate(() => (window.skyPaint.bursts = []))
    await click(x, y)
    await page.waitForTimeout(250)
    assert.deepEqual(await page.evaluate(() => window.skyPaint.bursts), [])
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log(
    'Click and touch novas, cursor repulsion and reduced motion passed at desktop and phone widths',
  )
} finally {
  await browser.close()
}
