import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const page = await b.newPage({ viewport: { width: 1290, height: 820 } })
  page.setDefaultTimeout(100000)
  await page.addInitScript(() => {
    window.jobs = 0
    window.Worker = class extends Worker {
      constructor(url, options) {
        super(url, options)
        this.tex = !String(url).includes('pdf.worker')
      }
      postMessage(...args) {
        if (this.tex) window.jobs++
        if (window.holdBuild && args[0]?.main_tex_path) {
          window.holdBuild = false
          window.resumeBuild = () => super.postMessage(...args)
          return
        }
        return super.postMessage(...args)
      }
    }
  })
  await page.goto('http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187) + '/?demo=editor')
  await page.locator('.cm-content').waitFor()
  const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
  async function build(label) {
    const old = await page.evaluate(() => window.jobs)
    const art = page.locator('.emptyPreview .previewArt')
    const initial = label === 'First build' ? await art.boundingBox() : null
    if (initial) await art.evaluate((svg) => (svg.dataset.initial = 'yes'))
    const start = Date.now()
    await click('Build')
    if (label === 'First build') {
      const loader = art.locator('.pageStack')
      await loader.waitFor({ timeout: 8000 })
      await page.locator('.previewArt.building[data-initial=yes]').waitFor()
      assert.deepEqual(await art.boundingBox(), initial)
      assert.equal(await loader.locator('.sheet').count(), 3)
      const rotation = await loader.evaluate(
        (el) => el.getAnimations()[0]?.effect.getKeyframes().at(-1).transform,
      )
      assert.match(rotation, /rotate\((360deg|1turn)\)/)
    }
    await page
      .locator('.tools .result')
      .filter({ hasText: /\d\.\d s/ })
      .waitFor()
    await page.locator('.page .textLayer span').first().waitFor()
    assert.equal(await page.locator('.preview .pageOrbit').count(), 0)
    const messages = (await page.evaluate(() => window.jobs)) - old
    console.log(label, Date.now() - start, 'ms', messages, 'worker messages')
    return messages
  }
  assert.ok((await build('First build')) > 0)
  await page.locator('.cm-content').focus()
  await page.keyboard.press('Control+Home')
  await page.keyboard.insertText('% Test exact cache key\n')
  await page.getByText('Out of date', { exact: true }).waitFor()
  await build('Changed')
  await click('Undo')
  await page.getByText('Out of date', { exact: true }).waitFor()
  const jobCount = await build('Undo')
  assert.equal(jobCount, 0)
  assert.equal(await build('Unchanged'), 0)
  console.log('Exact build reuse passed')

  // Hold a bad snapshot until a valid edit has superseded it, even on fast machines.
  await page.evaluate(() => (window.holdBuild = true))
  await page.locator('.cm-content').focus()
  await page.keyboard.press('Control+Home')
  await page.keyboard.insertText('\\UnknownLeafsetCommand\n')
  await click('Build')
  await page.waitForFunction(() => !!window.resumeBuild)
  await click('Undo')
  await page.evaluate(() => window.resumeBuild())
  await page.locator('.problem').filter({ hasText: /Source changed during build/ }).waitFor()
  assert.equal(await page.locator('.problem').getByText(/Line \d+/).count(), 0)
  assert.equal(await build('Recovered'), 0)
  console.log('Ignored stale diagnostics and kept the last good PDF')
} finally {
  await b.close()
}
