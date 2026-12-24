import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 780 } })
  p.setDefaultTimeout(10000)
  const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (r.url().includes('/api/') || /^https:/.test(r.url())) errors.push(r.url())
  })
  await p.goto(host + '/?demo=editor')
  await p.locator('.cm-content').waitFor()
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  await click('Settings')
  for (const [provider, task] of [
    ['Claude', 'Chat'],
    ['Gemini', 'Edit'],
  ]) {
    await click('AI connections')
    await p.getByRole('combobox', { name: 'Provider' }).selectOption(provider)
    await click('Preview connection')
    await p.getByLabel('Available models').selectOption('preview-text')
    await p.getByLabel('Use for').selectOption(task)
    await click('Use model')
  }
  await p.locator('.ruleSet summary').click()
  assert.equal(await p.getByLabel('Chat route').inputValue(), 'Key:Claude')
  assert.equal(await p.getByLabel('Edit route').inputValue(), 'Key:Gemini')
  await click('Close')
  for (const name of ['Gemini', 'Claude']) {
    if (name === 'Claude') await click('Toggle conversation')
    await p.getByLabel('Message Leafset').fill('Explain the example')
    await click('Send message')
    await p
      .getByText(name + ' · preview-text', { exact: false })
      .first()
      .waitFor()
    await click('Close')
  }
  await p.reload()
  await p.locator('.cm-content').waitFor()
  await p.getByLabel('Message Leafset').fill('Edit paragraph')
  await click('Send message')
  await p.getByRole('dialog', { name: 'AI connections' }).waitFor()
  assert.equal(await p.getByRole('combobox', { name: 'Provider' }).inputValue(), 'Gemini')
  await click('Preview connection')
  assert.equal(await p.getByLabel('Use for').inputValue(), 'Edit')
  assert.deepEqual(errors, [])
  console.log('Separate chat and editing routes, preview review and reconnect passed')
} finally {
  await b.close()
}
