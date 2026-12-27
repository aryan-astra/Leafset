import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { unpack } from '../src/archive.ts'

const url = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const request = new URL(route.request().url())
    if (request.origin !== url) return route.abort()
    if (request.pathname.startsWith('/api/')) return route.fulfill({ json: { providers: [] } })
    return route.continue()
  })
  await page.addInitScript(() => {
    window.backupFolder = async (parent) => {
      const root = await navigator.storage.getDirectory()
      const folder = await root.getDirectoryHandle(parent, { create: true })
      return folder.getDirectoryHandle('Copies', { create: true })
    }
    window.showDirectoryPicker = () => window.backupFolder('Manual')
  })
  await page.goto(url + '/?demo=projects')
  const button = (name) => page.getByRole('button', { name, exact: true }).last()
  await button('Import').click()
  await button('Drive or backup folder').click()
  await button('Choose folder').click()
  await button('Save a copy to folder').click()
  await page.getByText(/^Saved Leafset-/).waitFor()
  const archive = await page.evaluate(async () => {
    const folder = await window.showDirectoryPicker()
    for await (const entry of folder.values()) return Array.from(await (await entry.getFile()).bytes())
  })
  assert.ok(Object.keys(unpack(Uint8Array.from(archive))).some((path) => path.endsWith('.tex')))
  await page.evaluate(async () => {
    const { enableBackups } = await import('/src/backgroundBackup.ts')
    await enableBackups({ folder: await window.backupFolder('Automatic') }, 60)
  })
  await button('Replace backup destination').waitFor()
  await page.setViewportSize({ width: 340, height: 700 })
  assert.ok(await page.locator('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await button('Disconnect').click()
  await button('Allow access to Copies').waitFor()
  assert.ok(
    await page.evaluate(async () => {
      const { savedBackupFolder } = await import('/src/backgroundBackup.ts')
      return (await savedBackupFolder()).isSameEntry(await window.backupFolder('Automatic'))
    }),
  )
  await button('Allow access to Copies').click()
  await button('Apply interval').waitFor()
  await button('Disconnect').click()
  await button('Turn off automatic backups').waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
  console.log('Manual ZIP backup, same-name folder targeting and scoped disconnect passed')
} finally {
  await browser.close()
}
