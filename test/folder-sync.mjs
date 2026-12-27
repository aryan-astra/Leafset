import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { unpack } from '../src/archive.ts'

const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' })
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 } })
  const url = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  const page = await context.newPage()
  const errors = []
  context.on('page', (tab) => tab.on('pageerror', (e) => errors.push(e.message)))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/api/repository', (route) => route.fulfill({ status: 404 }))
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
  const unsent = page.getByText(/^1 project is waiting to sync/)
  await unsent.waitFor()
  assert.equal(await page.getByText(/^Last synced /).count(), 0)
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
  await unsent.waitFor()
  assert.deepEqual(await contents(), [[]])
  await page.evaluate(() => {
    window.restoreWrites()
    window.dispatchEvent(new Event('online'))
  })
  await page.getByText(/^Last synced /).waitFor()
  assert.equal(await unsent.count(), 0)
  const [bytes] = await contents()
  assert.equal(unpack(Uint8Array.from(bytes))['main.tex'], 'Synthetic content')
  await page.setViewportSize({ width: 340, height: 700 })
  assert.ok(await page.locator('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await page.evaluate(async () => {
    const { library, persist } = await import('/src/storage.ts')
    const [p] = await library()
    p.files[p.main] = 'Resumed'
    p.revision++
    await persist(p)
    const write = FileSystemFileHandle.prototype.createWritable
    FileSystemFileHandle.prototype.createWritable = async function (...args) {
      if (this.name.endsWith('.zip')) {
        FileSystemFileHandle.prototype.createWritable = write
        await new Promise((resolve) => (window.resumeWrite = resolve))
      }
      return write.apply(this, args)
    }
  })
  await unsent.waitFor()
  assert.ok(await page.locator('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await page.getByRole('button', { name: 'Sync now' }).click()
  await page.waitForFunction(() => !!window.resumeWrite)
  await page.getByRole('button', { name: 'Pause sync' }).click()
  await page.getByRole('button', { name: 'Resume sync' }).click()
  await page.evaluate(() => window.resumeWrite())
  await page.getByText(/^Last synced /).waitFor()
  const archives = await contents()
  assert.equal(await unsent.count(), 0)
  assert.equal(archives.length, 2)
  assert.ok(archives.some((zip) => unpack(Uint8Array.from(zip))['main.tex'] === 'Resumed'))
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.reload()
  const indicator = (text) => page.getByRole('button', { name: 'Storage · ' + text, exact: true })
  const star = page.getByRole('button', { name: 'Star Test', exact: true })
  await indicator('Synced folder').waitFor()
  await star.click()
  await indicator('Changes waiting').waitFor()
  await star.click()
  await indicator('Synced folder').click()
  await page.getByText(/^Last synced /).waitFor()
  assert.equal(await unsent.count(), 0)
  await page.setViewportSize({ width: 340, height: 700 })
  await page.evaluate(() => {
    localStorage.removeItem('leafset.library')
    window.dispatchEvent(new StorageEvent('storage', { key: 'leafset.library' }))
  })
  await page.getByRole('button', { name: 'Reload library', exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: /^Reconnect|^Disconnect|^Sync now/ }).count(), 0)
  assert.ok(await page.locator('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await page.getByRole('button', { name: 'Reload library', exact: true }).click()
  await page.getByRole('button', { name: 'Import', exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Folder ZIP recovery after interrupted write, network return and rapid pause/resume passed',
  )
} finally {
  await browser.close()
}
