import { unzipSync, strFromU8 } from 'fflate'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1536, height: 729 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (
      (!r.url().startsWith(host + '/') && !/^(data:|blob:)/.test(r.url())) ||
      r.url().includes('/api/')
    )
      errors.push('Unexpected request')
  })
  p.setDefaultTimeout(30000)
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  await p.goto(host + '/?demo=welcome')
  await p.getByText('Open developer preview').waitFor()
  const ink = () =>
    p.evaluate(() => {
      const c = document.querySelector('canvas')
      return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(Boolean)
    })
  assert.equal(await ink(), false)
  await p.mouse.move(1300, 300)
  await p.waitForTimeout(220)
  assert.equal(await ink(), true)
  await p.waitForTimeout(1600)
  assert.equal(await ink(), false)
  await click('Open developer preview')
  await p.locator('.list .project').first().waitFor()
  const offsets = await p.evaluate(() =>
    [...document.querySelectorAll('.columnHead span')].map((s, i) =>
      Math.abs(
        s.getBoundingClientRect().left +
          parseFloat(getComputedStyle(s).paddingLeft) -
          document
            .querySelectorAll('.openProject strong,.openProject .tableCell')
            [i].getBoundingClientRect().left,
      ),
    ),
  )
  assert(
    offsets.every((n) => n <= 1),
    JSON.stringify(offsets),
  )
  const rail = p.getByRole('separator', { name: 'Navigation width' })
  await rail.press('ArrowRight')
  await click('Settings')
  await click('Larger text')
  assert.equal(await p.locator('output').innerText(), '14 px')
  await click('Close')
  await p.locator('.list .openProject').filter({ hasText: 'Shade and Surface Heat' }).click()
  await p.locator('.cm-content').waitFor()
  assert.equal(await rail.getAttribute('aria-valuenow'), '208')
  await rail.press('Enter')
  const msg = p.getByLabel('Message Leafset')
  await msg.focus()
  assert.equal(await msg.evaluate((el) => getComputedStyle(el).outlineStyle), 'none')
  await p.getByLabel('ChatGPT model').selectOption('demo-reason')
  await msg.fill('Tighten the writing')
  await click('Send message')
  const confirm = async () => {
    await p.getByRole('checkbox').check()
    await click('Simulate response')
  }
  await confirm()
  await p.locator('.proposal').waitFor({ timeout: 120000 })
  await click('Apply 1')
  await p.locator('.page canvas').first().waitFor()
  // CodeMirror virtualizes offscreen lines. Compare full exported source instead of visible DOM text.
  async function exportText() {
    await click('Project settings')
    const ready = p.waitForEvent('download')
    await click('Export source ZIP')
    const file = await ready
    const parts = []
    for await (const bytes of await file.createReadStream()) parts.push(bytes)
    await click('Close')
    return strFromU8(unzipSync(Buffer.concat(parts))['main.tex'])
  }
  const source = await exportText()
  await click('Toggle conversation')
  await msg.fill('Explain the result')
  await click('Send message')
  const summary = p.locator('dialog pre')
  assert.match(await summary.textContent(), /\[Page 1\]/)
  await confirm()
  await p.locator('.turns .katex').first().waitFor()
  await click('New conversation')
  await p.getByLabel('Chat context').selectOption('General')
  await msg.fill('What is a proof?')
  await click('Send message')
  assert.doesNotMatch(await summary.textContent(), /\[Page 1\]|main\.tex|Tree shade/)
  await confirm()
  await p.locator('.turns .katex').first().waitFor()
  await click('Dock chat')
  assert.equal(await exportText(), source)
  await click('Back to projects')
  await p.locator('.project').first().waitFor()
  assert.equal(await p.locator('.project').count(), 3)
  assert.deepEqual(errors, [])
  console.log(
    'Offline developer preview, navigation, alignment, local edit, PDF reading and general chat passed',
  )
} finally {
  await b.close()
}
