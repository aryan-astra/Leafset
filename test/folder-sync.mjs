import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { unpack } from '../src/archive.ts'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 } })
  const url = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  const page = await context.newPage()
  const errors = []
  context.on('page', (tab) => tab.on('pageerror', (e) => errors.push(e.message)))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await page.evaluate(async () => {
    const { connectFolder } = await import('/src/libraryProfile.ts')
    const folder = await navigator.storage.getDirectory()
    const profile = await connectFolder(folder)
    localStorage.setItem('leafset.library', JSON.stringify(profile))
    sessionStorage.inside = 'yes'
    sessionStorage.openStorage = '1'
  })
  await page.reload()
  await page.getByText(/^Last synced /).waitFor()
  await page.evaluate(async () => {
    const { project } = await import('/src/project.ts')
    const { persist } = await import('/src/storage.ts')
    await persist(project('Test', { 'main.tex': 'Synthetic content' }, 'main.tex'))
    const write = FileSystemFileHandle.prototype.createWritable
    FileSystemFileHandle.prototype.createWritable = async function (...args) {
      if (this.name.endsWith('.zip')) throw Error('Simulated interruption')
      return write.apply(this, args)
    }
    window.restoreWrites = () => (FileSystemFileHandle.prototype.createWritable = write)
  })
  await page.getByRole('button', { name: 'Sync now' }).click()
  const contents = () =>
    page.evaluate(async () => {
      const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('Leafset')
      const archives = []
      for await (const file of folder.values())
        if (file.name.endsWith('.zip')) archives.push(Array.from(await (await file.getFile()).bytes()))
      return archives
    })
  await page.getByText(/Simulated interruption/).waitFor({ timeout: 10000 })
  assert.deepEqual(await contents(), [[]])
  await page.evaluate(() => {
    window.restoreWrites()
    window.dispatchEvent(new Event('online'))
  })
  await page.getByText(/^Last synced /).waitFor()
  const [bytes] = await contents()
  assert.equal(unpack(Uint8Array.from(bytes))['main.tex'], 'Synthetic content')
  await page.setViewportSize({ width: 340, height: 700 })
  assert.ok(await page.locator('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  assert.deepEqual(errors, [])
  console.log('Folder ZIP recovery after interrupted write and network return passed')
} finally {
  await browser.close()
}
