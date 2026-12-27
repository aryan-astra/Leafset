import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 800 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(14000)
  await page.route('**/api/repository', (route) => route.fulfill({ status: 404 }))
  await page.addInitScript(() => {
    if (window.top !== window || !window.FileSystemDirectoryHandle) return
    const open = FileSystemDirectoryHandle.prototype.getFileHandle
    FileSystemDirectoryHandle.prototype.getFileHandle = function (name, options) {
      if (window.rejectBackup && options?.create && name.startsWith('Leafset-'))
        return Promise.reject(new Error('Mock backup folder is offline'))
      return open.call(this, name, options)
    }
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('Recurring', { create: true })
  })
  const url = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187) + '/?demo=projects'
  await page.clock.install()
  await page.goto(url)
  const button = (name) => page.getByRole('button', { name, exact: true }).last()
  await button('Import').click()
  await button('Drive or backup folder').click()
  await button('Choose folder').click()
  await page.getByText('Automatic backups', { exact: true }).click()
  const zipNames = () =>
    page.evaluate(async () => {
      const folder = await window.showDirectoryPicker()
      const zips = []
      for await (const handle of folder.values())
        if (handle.name.endsWith('.zip')) zips.push(handle.name)
      return zips.sort()
    })
  assert.deepEqual(await zipNames(), [])
  await page.getByLabel('Backup interval').selectOption('1')
  await button('Enable automatic backups').click()
  await page.getByText(/every 1 min.*Last copy saved/).waitFor()
  const initial = await zipNames()
  assert.equal(initial.length, 3)
  await page.evaluate(async (name) => {
    const { readBackup, saveBackup } = await import('/src/backupDestinations.ts')
    const target = { folder: await window.showDirectoryPicker() }
    const bytes = await readBackup(target, { id: name, name })
    window.rejectBackup = false
    await saveBackup(target, name, bytes)
    const changed = bytes.slice()
    changed[0] ^= 1
    const collision = await saveBackup(target, name, changed).then(
      () => false,
      () => true,
    )
    const saved = await readBackup(target, { id: name, name })
    if (!collision || !saved.every((b, i) => b === bytes[i])) throw Error('Replaced a backup')
  }, initial[0])
  // Identical folder labels must never authorize a different directory.
  const sameLabel = await page.evaluate(async () => {
    const { disconnectBackups, savedBackupFolder } = await import('/src/backgroundBackup.ts')
    const other = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle('Other', {
      create: true,
    })
    const folder = await other.getDirectoryHandle('Recurring', { create: true })
    await disconnectBackups({ folder })
    return (await savedBackupFolder())?.isSameEntry(await window.showDirectoryPicker())
  })
  assert.equal(sameLabel, true)
  const revision = async (edit) =>
    page.evaluate(async (edit) => {
      const { library, persist } = await import('/src/storage.ts')
      const p = (await library())[0]
      if (edit) p.files[p.main] += '\n% latest recurring backup test'
      await persist({ ...p, revision: p.revision + 1, updated: Date.now() + 10 })
      return p.id
    }, edit)
  const id = await revision(false)
  const flush = () =>
    page.evaluate(async (id) => {
      const { flushBackups } = await import('/src/backgroundBackup.ts')
      return flushBackups(id)
    }, id)
  assert.equal(await flush(), true)
  assert.deepEqual(await zipNames(), initial)

  await revision(true)
  await page.evaluate(() => {
    window.rejectBackup = true
  })
  await page.clock.fastForward(61000)
  await page.getByRole('alert').filter({ hasText: 'Mock backup folder is offline' }).waitFor()
  assert.deepEqual(await zipNames(), initial)
  await page.evaluate(async (failed) => {
    const { library } = await import('/src/storage.ts')
    const { flushBackups } = await import('/src/backgroundBackup.ts')
    await flushBackups((await library()).find((p) => p.id !== failed).id)
  }, id)
  assert.equal(
    await page.getByRole('alert').filter({ hasText: 'Mock backup folder is offline' }).count(),
    1,
  )
  await page.evaluate(() => {
    window.rejectBackup = false
  })
  await page.clock.fastForward(31000)
  await page.locator('select[aria-label=Backup] option').nth(3).waitFor({ state: 'attached' })
  const changed = (await zipNames()).find((name) => !initial.includes(name))
  assert.ok(changed)
  assert.equal(await flush(), true)
  assert.equal((await zipNames()).length, 4)
  await page.evaluate(() =>
    Object.defineProperty(document, 'hidden', { value: true, configurable: true }),
  )
  await revision(true)
  await page.locator('select[aria-label=Backup] option').nth(4).waitFor({ state: 'attached' })
  assert.equal((await zipNames()).length, 5)
  await page.evaluate(() => Reflect.deleteProperty(document, 'hidden'))
  await page.setViewportSize({ width: 320, height: 640 })
  assert.ok(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth))
  await page.getByLabel('Backup', { exact: true }).selectOption(changed)
  await button('Restore as new project').click()
  await page.getByText(/Added .+\(copy\) to Projects/).waitFor()
  const restored = await page.evaluate(async () => {
    const { library } = await import('/src/storage.ts')
    return (await library()).find((p) => p.name.endsWith('(copy)'))
  })
  assert.match(restored.files[restored.main], /latest recurring backup test/)
  assert.deepEqual(restored.history, [])
  assert.equal(restored.comments, undefined)
  await page.reload()
  const folder = await page.evaluate(async () => {
    const { savedBackupFolder } = await import('/src/backgroundBackup.ts')
    return (await savedBackupFolder())?.name
  })
  assert.equal(folder, 'Recurring')
  await button('Import').click()
  await button('Drive or backup folder').click()
  await button('Turn off automatic backups').click()
  await button('Turn off automatic backups').waitFor({ state: 'hidden' })
  const off = await zipNames()
  await page.clock.fastForward(61000)
  assert.deepEqual(await zipNames(), off)
  assert.deepEqual(errors, [])
  console.log(
    'Opt-in, periodic backup, unchanged project, retry, narrow restore, reload and disabling passed',
  )
} finally {
  await browser.close()
}
