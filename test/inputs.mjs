import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  p.setDefaultTimeout(35000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => p.getByRole('button', { name, exact: true }).last()
  const click = (name) => btn(name).click()
  await p.goto('http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187) + '/?demo=editor')
  await p.locator('.cm-content').waitFor()
  console.log(
    'Browser capabilities',
    await p.evaluate(async () => {
      try {
        return [
          await window.LanguageModel?.availability(),
          await window.LanguageModel?.availability({
            expectedInputs: [{ type: 'image' }, { type: 'text', languages: ['en'] }],
            expectedOutputs: [{ type: 'text', languages: ['en'] }],
          }),
          await (window.SpeechRecognition || window.webkitSpeechRecognition)?.available?.({
            langs: [navigator.language],
            processLocally: true,
          }),
        ]
      } catch {
        return 'unavailable'
      }
    }),
  )
  await p.evaluate(() => {
    class Speech {
      get processLocally() {
        return true
      }
      set processLocally(v) {
        if (!v) throw Error()
      }
      start() {
        this.onresult({ results: [[{ transcript: 'Test dictation' }]] })
        this.onend()
      }
      abort() {}
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: Speech })
    Object.defineProperty(window, 'LanguageModel', {
      value: {
        availability: async () => 'available',
        create: async () => ({
          destroy() {},
          prompt: async (v) => (typeof v === 'string' ? 'A local answer' : 'x = y'),
        }),
      },
    })
  })
  await click('Dictate a message')
  assert.equal(await p.getByLabel('Message Leafset').inputValue(), 'Test dictation')
  await p.getByLabel('Message Leafset').fill('')
  await click('Find literature')
  await click('Add reference')
  await click('Close')
  await click('references.bib')
  assert((await p.locator('.cm-content').innerText()).includes('Attention Is All You Need'))
  await click('main.tex')
  await click('Toggle conversation')
  await p.getByLabel('Message Leafset').fill('Explain this equation')
  await click('Send message')
  await p.getByRole('checkbox').check()
  await click('Simulate response')
  await p.locator('.turns .katex').first().waitFor()
  await p.screenshot({ path: '.cache/n-chat.png' })
  await click('New conversation')
  assert.equal(await p.locator('.turns').count(), 0)
  await click('Dock chat')
  await click('Whiteboard to LaTeX')
  const bytes = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 100
    c.height = 60
    const x = c.getContext('2d')
    x.fillStyle = 'white'
    x.fillRect(0, 0, 100, 60)
    x.fillStyle = 'black'
    x.font = '20px serif'
    x.fillText('y = x', 12, 27)
    return c.toDataURL().split(',')[1]
  })
  await p
    .locator('dialog input[type=file]')
    .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from(bytes, 'base64') })
  await p.locator('.whiteboard').evaluate((img) => img.decode())
  await click('Transcribe locally')
  await p.waitForFunction(() => document.querySelector('dialog textarea')?.value === 'x = y')
  await p.locator('dialog textarea').fill('')
  await p.locator('dialog textarea').fill('Manual correction')
  await click('Trace drawing')
  assert((await p.locator('dialog textarea').inputValue()).includes('picture'))
  await click('Insert at cursor')
  await p.waitForFunction(() => document.querySelector('.cm-content').textContent.includes('picture'))
  await click('Undo')
  await click('Settings')
  await p.locator('.ruleSet summary').click()
  await p.getByLabel('Chat route').selectOption('Browser')
  await click('Close')
  await click('Toggle conversation')
  await p.getByLabel('Message Leafset').fill('Explain the result')
  await click('Send message')
  await p.getByRole('checkbox').check()
  await click('Run locally')
  await p.getByText('A local answer', { exact: true }).waitFor()
  await click('Back to projects')
  await p.locator('button.star').first().click()
  await click('Starred')
  assert.equal(await p.locator('.project').count(), 1)
  await click('Projects')
  await p.getByLabel('Find a project').fill('methods.tex')
  assert.equal(await p.locator('.project').count(), 1)
  console.log('Passed library, threads, math, literature, trace and simulated browser AI checks')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
