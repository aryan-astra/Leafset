import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch({ channel: 'chrome' })
const mib = (bytes) => Number((bytes / 1048576).toFixed(2))

async function profile(screen, theme, width, height) {
  const mobile = width < 500
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} })
    return route.continue()
  })
  const session = await page.context().newCDPSession(page)
  await session.send('Performance.enable')
  await page.addInitScript(() => {
    window.framesDrawn = 0
    const { clearRect } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.matches('.sky canvas:first-child')) window.framesDrawn++
      return clearRect.apply(this, args)
    }
  })
  const selector = { welcome: '.sky.lit', projects: '.shelf', editor: '.cm-content' }[screen]
  await page.goto(origin + '/?demo=' + screen + '&theme=' + theme)
  await page.locator(selector).first().waitFor()
  const startup = await page.evaluate(() => ({
    readyMs: Math.round(performance.now()),
    canvasBytes: Array.from(document.querySelectorAll('.sky canvas')).reduce(
      (bytes, canvas) => bytes + canvas.width * canvas.height * 4,
      0,
    ),
  }))
  async function sample() {
    const { metrics } = await session.send('Performance.getMetrics')
    return {
      ...Object.fromEntries(metrics.map(({ name, value }) => [name, value])),
      frames: await page.evaluate(() => window.framesDrawn),
    }
  }
  // Warm up each scene, then leave it untouched. CPU and heap vary with machine load.
  await page.waitForTimeout(screen === 'welcome' || theme === 'hanami' ? 16000 : 2000)
  const start = await sample()
  await page.waitForTimeout(3000)
  const end = await sample()
  const frames = end.frames - start.frames
  const elapsed = end.Timestamp - start.Timestamp
  const runningAnimations = await page.evaluate(
    () => document.getAnimations().filter((a) => a.playState === 'running').length,
  )
  console.log({
    screen,
    theme,
    width,
    readyMs: startup.readyMs,
    skyMiB: mib(startup.canvasBytes),
    heapMiB: mib(end.JSHeapUsedSize),
    rendererCpuMsPerSecond: Math.round((1000 * (end.ProcessTime - start.ProcessTime)) / elapsed),
    frames,
    runningAnimations,
  })
  if (screen === 'welcome') {
    assert.ok(start.frames > 1, 'Welcome motion must play on arrival')
    assert.equal(frames, 0, 'The sky must stop drawing at rest')
    assert.ok(startup.canvasBytes < 12 * 1024 ** 2, 'Bound the two visible canvas surfaces')
    if (mobile) await page.touchscreen.tap(45, 220)
    else await page.mouse.move(45, 220)
    await page.waitForFunction((last) => window.framesDrawn > last + 1, end.frames)
  }
  if (theme === 'hanami') assert.equal(runningAnimations, 0, 'Blossoms must settle after opening')
  assert.deepEqual(errors, [])
  await page.close()
}

try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await profile('welcome', 'cosmos', width, height)
    await profile('projects', 'hanami', width, height)
    await profile('editor', 'cosmos', width, height)
  }
} finally {
  await browser.close()
}
