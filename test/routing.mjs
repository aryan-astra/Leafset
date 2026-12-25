import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (
      (!r.url().startsWith(host + '/') && !/^(data:|blob:)/.test(r.url())) ||
      r.url().includes('/api/')
    )
      errors.push('Unexpected request')
  })
  p.setDefaultTimeout(35000)
  await p.goto(host + '/?demo=editor')
  await p.locator('.cm-content').waitFor()
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  const msg = p.getByLabel('Message Leafset')
  const send = async (text) => {
    await msg.fill(text)
    await click('Send message')
  }
  await click('Settings')
  await p.locator('.ruleSet summary').click()
  await p.getByLabel('Chat route').selectOption('Claude')
  await p.getByLabel('Edit route').selectOption('Gemini')
  await p.getByLabel('Illustration route').selectOption('Gemini')
  await click('Close')
  await send('Generate an image of a microscope')
  assert.equal(await p.getByLabel('Outgoing prompt').inputValue(), 'Generate an image of a microscope')
  assert.equal(await p.locator('.handoff a').getAttribute('href'), 'https://gemini.google.com/app')
  await click('Close')
  await click('Toggle conversation')
  await send('Explain the example')
  assert.equal(await p.locator('.handoff a').getAttribute('href'), 'https://claude.ai/new')
  await p.getByLabel('Paste the answer').fill('The two samples differ by $x-y$.')
  await click('Add to chat')
  await p.locator('.turns .katex').first().waitFor()
  await click('Dock chat')
  await send('Humanize this paragraph')
  assert.match(await p.getByLabel('Outgoing prompt').inputValue(), /Preserve every fact/)
  const paste = p.getByLabel('Paste the JSON edit')
  await paste.fill('not valid JSON')
  await click('Check proposed edits')
  await p.locator('.handoff [role=alert]').waitFor()
  await paste.fill(
    JSON.stringify({
      note: 'Shorter opening.',
      edits: [
        { before: 'This example paper introduces a method for', after: 'We present a method for' },
      ],
    }),
  )
  await click('Check proposed edits')
  await p.locator('.proposal').waitFor({ timeout: 120000 })
  assert.match(await p.locator('.cm-content').innerText(), /This example paper/)
  await click('Keep all')
  await p.locator('.page canvas').first().waitFor()
  assert.match(await p.locator('.cm-content').innerText(), /We present a method for/)
  assert.deepEqual(errors, [])
  console.log('Manual image, chat, writing and reviewed edit routes passed without network calls')
} finally {
  await b.close()
}
