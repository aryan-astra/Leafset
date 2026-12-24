import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 800 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(14500)
  await p.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('Test', { create: true })
  })
  const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  await p.goto(host + '/?demo=projects')
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  await click('Import')
  await click('Drive or backup folder')
  await click('Choose folder')
  await click('Save a copy to folder')
  await p.getByText(/^Saved .*\.zip/).waitFor()
  const first = await p.getByLabel('Backup', { exact: true }).inputValue()
  assert.match(first, /zip$/)
  await click('Save a copy to folder')
  await p.locator('select[aria-label=Backup] option').nth(1).waitFor({ state: 'attached' })
  await p.setViewportSize({ width: 320, height: 640 })
  await click('Restore as new project')
  await p.getByText(/Added .*\(copy\) to Projects/).waitFor()
  assert.ok(await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth))
  await click('Disconnect')
  await click('Close')
  await p
    .getByText(/\(copy\)/)
    .filter({ visible: true })
    .first()
    .waitFor()
  assert.deepEqual(errors, [])
  console.log('Two independent ZIP copies written, mobile restore and disconnect passed')
} finally {
  await browser.close()
}
