import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const origin = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
const page = await browser.newPage({ viewport: { width: 1270, height: 800 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(9500)
const button = (name) => page.getByRole('button', { name, exact: true }).last()
const click = (name) => button(name).click()
const speech = page.getByRole('dialog', { name: 'Voice & language' })
const errors = [],
  calls = []
const link = {
  credential: randomUUID(),
  provider: 'Sarvam',
  expires: Date.now() + 3600000,
  models: ['text', 'vision'],
  modelMetadata: {
    text: { reasoningEfforts: ['low', 'high'], defaultReasoningEffort: 'low' },
    vision: { imageInput: true },
  },
}
const fixture = randomUUID()
try {
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.streams = []
    const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (options) => {
      const stream = await capture(options)
      window.streams.push(stream)
      return stream
    }
  })
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const respond = (json) => route.fulfill({ json })
    if (url.pathname === '/api/storage/config') return respond({ providers: [] })
    const data = route.request().postDataJSON() || {}
    switch (url.pathname) {
      case '/api/session':
        return respond({ status: 'connected', sharing: true })
      case '/api/models':
        return respond({ models: [{ slug: 'plan', displayName: 'Writing' }] })
      case '/api/add-key':
        assert.equal(data.key, fixture)
        assert.equal(data.provider, 'Sarvam')
        return respond(link)
      case '/api/restore-links':
        return respond({ links: [link] })
      case '/api/sarvam-tool':
      case '/api/transcribe':
        assert.equal(data.credential, link.credential)
        assert.equal(data.confirm, true)
        assert(!data.context && !data.target)
        calls.push(data)
        if (data.tool === 'speak') return respond({ audio: Buffer.alloc(128).toString('base64') })
        return respond({
          text:
            data.tool === 'translate'
              ? 'अनुवाद'
              : data.tool === 'parse'
                ? 'Scanned text'
                : data.jpeg
                  ? 'x = y'
                  : 'Try a shorter title',
        })
      default:
        return respond({})
    }
  })
  await page.goto(origin)
  await click('Continue locally')
  await click('Research paper')
  await click('Create project')
  await page.locator('.cm-content').waitFor()
  await click('Whiteboard to LaTeX')
  await click('Connect an image model')
  await page.locator('dialog').getByLabel('Provider', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  const draft = page.getByLabel('Message Leafset')
  await draft.fill('Existing draft')
  await click('Dictate a message')
  await click('Connect Sarvam')
  assert.equal(
    await page.locator('dialog').getByLabel('Provider', { exact: true }).inputValue(),
    'Sarvam',
  )
  await page.getByPlaceholder('Paste your key').fill(fixture)
  await click('Add key')
  await page.getByLabel('Available models').waitFor()
  assert.equal(await page.getByLabel('Use for', { exact: true }).inputValue(), 'none')
  await page.locator('dialog').getByLabel('Reasoning effort').selectOption('high')
  await click('Done')
  await speech.waitFor()
  assert(
    !(await page.evaluate((s) => JSON.stringify([sessionStorage, localStorage]).includes(s), fixture)),
  )
  assert.equal(await page.evaluate(() => streams.length), 0)
  await speech.screenshot({ path: '.cache/sarvam-speech.png' })
  await click('Start recording')
  await speech.getByText(/Stop recording/).waitFor()
  await page.waitForTimeout(430)
  await speech.getByText(/Stop recording/).click()
  await speech.locator('audio').waitFor()
  assert.equal(calls.length, 0)
  assert(await page.evaluate(() => streams.every((s) => !s.active)))
  await click('Transcribe with Sarvam')
  await click('Add to message')
  assert.equal(calls[0].tool, 'dictate')
  assert.ok(calls[0].audio.length > 60)
  assert.equal(await draft.inputValue(), 'Existing draft Try a shorter title')
  await click('Dictate a message')
  await click('Start recording')
  await speech.getByText(/Stop recording/).waitFor()
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => streams.every((s) => !s.active))
  assert.equal(calls.length, 1)
  await click('Dictate a message')
  await click('Translate')
  await click('Translate passage')
  await speech.getByLabel('Translation', { exact: true }).waitFor()
  await click('Read aloud')
  await click('Generate audio')
  await speech.locator('audio').waitFor()
  for (const width of [390, 320, 1280]) {
    await page.setViewportSize({ width, height: 790 })
    assert(await speech.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    if (width === 320) await speech.screenshot({ path: '.cache/sarvam-small.png' })
  }
  await page.keyboard.press('Escape')
  await click('Whiteboard to LaTeX')
  const bytes = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1])
  await page
    .getByLabel('Whiteboard photo')
    .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from(bytes, 'base64') })
  await page.getByText('Use a connected image model', { exact: true }).click()
  await page.getByPlaceholder('Leave blank to transcribe LaTeX').fill('What is the formula?')
  await click('Send photo to Sarvam')
  await page.waitForFunction(() => document.querySelector('dialog textarea')?.value === 'x = y')
  assert.equal(calls.at(-1).model, 'vision')
  assert.equal(calls.at(-1).question, 'What is the formula?')
  await page.getByText('Read scanned text with Sarvam Vision', { exact: true }).click()
  await click('Extract text with Sarvam')
  await page.waitForFunction(() => document.querySelector('dialog textarea')?.value === 'Scanned text')
  assert.equal(calls.at(-1).tool, 'parse')
  assert(!calls.at(-1).question)
  await click('Add to message')
  assert.match(await draft.inputValue(), /Scanned text$/)
  await click('Build PDF')
  await page.locator('.page canvas').first().waitFor({ timeout: 80000 })
  const before = calls.length
  await click('Whiteboard to LaTeX')
  await click('Preview page')
  await page.locator('.whiteboard').evaluate((img) => img.decode())
  const whiteboard = page.getByRole('dialog', { name: 'Whiteboard to LaTeX' })
  assert.equal(calls.length, before)
  await page.getByText('Read scanned text with Sarvam Vision', { exact: true }).click()
  await whiteboard.screenshot({ path: '.cache/sarvam-page.png' })
  await page.setViewportSize({ width: 320, height: 760 })
  assert(await whiteboard.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await click('Extract text with Sarvam')
  await page.waitForFunction(() => document.querySelector('dialog textarea')?.value === 'Scanned text')
  assert(calls.at(-1).jpeg.startsWith('/9j/'))
  assert.equal(calls.at(-1).pdf, undefined)
  assert.equal(calls.length, before + 1)
  assert.deepEqual(errors, [])
  console.log(
    'Sarvam setup, draft, microphone cleanup, translation, speech and separate vision model passed',
  )
} catch (error) {
  await page.screenshot({ path: '.cache/sarvam-error.png' }).catch(() => {})
  console.log(errors)
  throw error
} finally {
  await browser.close()
}
