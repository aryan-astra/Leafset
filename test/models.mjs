import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(30000)
  page.setDefaultNavigationTimeout(90000)
  const credential = randomUUID()
  const legacyCredential = randomUUID()
  const expires = Date.now() + 3600000
  const initialModels = [
    { slug: 'plan-first', displayName: 'Plan first' },
    {
      slug: 'plan-second',
      displayName: 'Plan second',
      reasoningEfforts: ['light', 'deep'],
      defaultReasoningEffort: 'deep',
    },
  ]
  let planModels = initialModels
  let models = ['api-fast', 'api-reason']
  let effort = ['low', 'high']
  const errors = []
  const requests = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(
    ({ credential, legacyCredential, expires }) => {
      if (sessionStorage.inside) return
      sessionStorage.inside = 'yes'
      sessionStorage.leafsetLinks = JSON.stringify([
        { provider: 'OpenAI', credential, model: 'old-id', manualModel: false, expires },
        { provider: 'Perplexity', credential: legacyCredential, model: 'sonar', expires },
      ])
    },
    { credential, legacyCredential, expires },
  )
  const gate = Promise.withResolvers()
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const respond = (json) => route.fulfill({ json })
    if (url.pathname === '/api/storage/config') return respond({ providers: [] })
    if (url.origin === host) {
      if (url.pathname === '/api/session') return respond({ status: 'connected', sharing: true })
      if (url.pathname === '/api/models') return respond({ models: planModels })
      if (url.pathname === '/api/edit') {
        requests.push(route.request().postDataJSON())
        if (requests.length === 1) await gate.promise
        return respond({
          text: JSON.stringify({ note: 'Synthetic editor response.', edits: [] }),
          usage:
            requests.length === 1
              ? { input: 700, output: 100, total: 800, cached: 20, reasoning: 13, contextWindow: 8000 }
              : { input: 40, output: 10, total: 50, contextWindow: 1000 },
        })
      }
      if (url.pathname === '/api/restore-links')
        return respond({
          links: [
            {
              provider: 'OpenAI',
              credential,
              expires,
              models,
              modelMetadata: {
                'api-fast': { displayName: 'API fast' },
                'api-reason': {
                  displayName: 'API reasoning',
                  reasoningEfforts: effort,
                  defaultReasoningEffort: 'low',
                },
              },
            },
            {
              provider: 'Perplexity',
              credential: legacyCredential,
              expires,
              models: ['perplexity/sonar'],
            },
          ],
        })
      if (!url.pathname.startsWith('/api/')) return route.continue()
    }
    errors.push(url.href)
    return route.abort()
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
  const trigger = page.getByRole('button', { name: /Model and provider/ })
  const picker = page.getByRole('group', { name: 'Model and provider' })
  const modelSelect = picker.getByLabel('OpenAI model')
  const effortSelect = picker.getByLabel('Reasoning effort')
  const refresh = () => page.evaluate(() => window.dispatchEvent(new Event('focus')))

  await page.goto(host)
  await click('Research paper')
  await click('Create project')
  await page.locator('.cm-content').waitFor()
  await page.getByRole('button', { name: /ChatGPT · Plan first/ }).waitFor()
  await trigger.press('Space')
  await picker.waitFor()
  await picker.getByLabel('ChatGPT model').selectOption('plan-second')
  assert.deepEqual(await effortSelect.locator('option').allTextContents(), [
    'Provider default (Deep)',
    'Light',
    'Deep',
  ])
  await effortSelect.selectOption('light')
  await picker.getByLabel('Provider').selectOption('Key:Perplexity')
  assert.equal(await picker.getByLabel('Perplexity model').inputValue(), 'sonar')
  await picker.getByLabel('Provider').selectOption('Key:OpenAI')
  assert.equal(await modelSelect.inputValue(), 'api-fast')
  assert.equal(await effortSelect.count(), 0)
  await modelSelect.selectOption('api-reason')
  assert.deepEqual(await effortSelect.locator('option').allTextContents(), [
    'Provider default (Low)',
    'Low',
    'High',
  ])
  await effortSelect.selectOption('high')
  await page.keyboard.press('Escape')
  await picker.waitFor({ state: 'hidden' })
  assert.match(await trigger.innerText(), /OpenAI · API reasoning · High/)

  await click('Settings')
  const settings = page.getByRole('dialog', { name: 'Settings' })
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(await settings.evaluate((el) => el.scrollWidth <= el.clientWidth))
    const disconnect = settings.getByRole('button', { name: 'Disconnect', exact: true })
    assert.ok(await disconnect.evaluate((el) => el.scrollWidth <= el.clientWidth))
  }
  await click('AI connections')
  const connections = page.getByRole('dialog', { name: 'AI connections' })
  assert.equal(await connections.getByLabel('Available models').inputValue(), 'api-reason')
  assert.equal(await connections.getByLabel('Reasoning effort').inputValue(), 'high')
  await connections.getByLabel('Reasoning effort').selectOption('low')
  await connections.getByLabel('Use for').selectOption('none')
  await click('Use model')
  assert.equal(
    await page.getByRole('dialog', { name: 'Settings' }).getByLabel('ChatGPT model').inputValue(),
    'plan-second',
  )
  await click('Close')
  assert.match(await trigger.innerText(), /OpenAI · API reasoning · Low/)

  await page.reload()
  await page.locator('.openProject').first().click()
  await page.getByRole('button', { name: /OpenAI · API reasoning · Low/ }).waitFor()
  await page.getByLabel('Message Leafset').fill('Make the opening sentence concise.')
  await click('Preview request')
  await page.getByRole('dialog', { name: 'Review what you share' }).waitFor()
  assert.equal(requests.length, 0)
  assert.equal(await page.locator('dialog input[type=checkbox]').count(), 0)
  await page
    .getByRole('region', { name: 'Request content' })
    .getByText('Make the opening sentence concise.', { exact: true })
    .waitFor()
  await page.getByText('Additional context', { exact: true }).click()
  await page.locator('dialog code').waitFor()
  await click('Back to draft')
  assert.equal(
    await page.getByLabel('Message Leafset').inputValue(),
    'Make the opening sentence concise.',
  )
  assert.equal(requests.length, 0)
  await click('Send message')
  await page.locator('.activity').filter({ hasText: 'Thinking…' }).waitFor()
  assert.equal(
    await page.locator('.turns .bubble').last().innerText(),
    'Make the opening sentence concise.',
  )
  gate.resolve()
  await page.getByText('Synthetic editor response.', { exact: true }).waitFor()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].credential, credential)
  assert.equal(requests[0].model, 'api-reason')
  assert.equal(requests[0].effort, 'low')
  const stats = page.getByRole('group', { name: 'Token details' })
  await click('Token usage')
  await stats.getByText('Context · 10%', { exact: true }).waitFor()
  assert.match(await stats.innerText(), /Reasoning\s+13/)
  await page.keyboard.press('Escape')
  effort = ['high']
  await refresh()
  await page.getByRole('button', { name: 'Model and provider · OpenAI · API reasoning' }).waitFor()
  await trigger.click()
  assert.equal(await effortSelect.inputValue(), '')
  await page.keyboard.press('Escape')
  models = ['api-fast']
  await refresh()
  await page.getByRole('button', { name: /OpenAI · API fast/ }).waitFor()
  await trigger.click()
  assert.equal(await effortSelect.count(), 0)
  await picker.getByLabel('Provider').selectOption('Connected')
  assert.equal(await picker.getByLabel('ChatGPT model').inputValue(), 'plan-second')
  assert.equal(await effortSelect.inputValue(), 'light')
  planModels = [initialModels[0]]
  await refresh()
  await picker.getByText(/saved model is unavailable/).waitFor()
  assert.equal(await picker.getByLabel('ChatGPT model').inputValue(), '')
  planModels = initialModels
  await refresh()
  await page.getByRole('button', { name: /ChatGPT · Plan second · Light/ }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByLabel('Message Leafset').fill('Shorten this sentence.')
  await click('Send message')
  await page.getByText('Synthetic editor response.', { exact: true }).nth(1).waitFor()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.equal(requests[1].model, 'plan-second')
  assert.equal(requests[1].effort, 'light')
  assert.ok(!JSON.stringify(requests[1].context).includes('contextWindow'))
  await click('Token usage')
  await stats.getByText('Context · 5%', { exact: true }).waitFor()
  await stats.getByText('850 tokens', { exact: true }).waitFor()
  await page.keyboard.press('Escape')

  planModels = [
    initialModels[0],
    { ...initialModels[1], displayName: 'Long name for testing a model in narrow workspaces' },
  ]
  await refresh()
  await page.getByRole('button', { name: /Model and provider.*Long name/ }).waitFor()
  await page.getByLabel('Message Leafset').fill('Please tighten the language.')
  for (const width of [1440, 1120, 1024, 768, 430, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    const layout = await page.locator('.composer > .row').evaluate((row) => {
      const attach = row.querySelector('[aria-label="Attach files"]').getBoundingClientRect()
      const send = row.querySelector('[aria-label="Send message"]').getBoundingClientRect()
      return { overflow: row.scrollWidth - row.clientWidth, offset: Math.abs(attach.y - send.y) }
    })
    assert.ok(
      layout.overflow <= 1 && layout.offset <= 1,
      'Composer at ' + width + 'px ' + JSON.stringify(layout),
    )
    if (!(await picker.isVisible())) await trigger.click()
    await picker.waitFor()
    const bounds = await picker.boundingBox()
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1, `Picker overflow at ${width}px`)
    await page.keyboard.press('Escape')
    await click('Token usage')
    const usageBounds = await stats.boundingBox()
    assert.ok(
      usageBounds.x >= 0 && usageBounds.x + usageBounds.width <= width + 1,
      `Usage overflow at ${width}px`,
    )
    await page.keyboard.press('Escape')
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('New conversation')
  assert.equal(await page.getByRole('button', { name: 'Token usage' }).count(), 0)
  // The local edition can use an installed browser model without a server or account.
  await page.evaluate(() => {
    window.modelCalls = []
    Object.defineProperty(window, 'LanguageModel', {
      value: {
        availability: async () => 'available',
        create: async () => ({
          prompt: async (input) => {
            window.modelCalls.push(input)
            return JSON.stringify({ note: 'Local response.', edits: [] })
          },
          destroy: () => window.modelCalls.push('destroyed'),
        }),
      },
    })
  })
  await page.setViewportSize({ width: 320, height: 800 })
  await trigger.click()
  await picker.getByLabel('Provider').selectOption('Browser')
  await picker.getByText(/installed browser model/).waitFor()
  assert.ok(await picker.evaluate((element) => element.scrollWidth <= element.clientWidth))
  await page.keyboard.press('Escape')
  await page.getByLabel('Message Leafset').fill('Check the local example.')
  await click('Preview request')
  await page.getByRole('dialog', { name: 'Review what you share' }).waitFor()
  assert.deepEqual(await page.evaluate(() => window.modelCalls), [])
  await click('Back to draft')
  await click('Send message')
  await page.getByText('Local response.', { exact: true }).waitFor()
  const calls = await page.evaluate(() => window.modelCalls)
  assert.equal(calls.length, 2)
  assert.match(calls[0], /Check the local example/)
  assert.equal(calls[1], 'destroyed')
  assert.equal(requests.length, 2)
  assert.deepEqual(errors, [])
  console.log('Provider routing, model and effort persistence, refresh and responsive picker passed')
} finally {
  await browser.close()
}
