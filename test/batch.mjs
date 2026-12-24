import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 780 } })
  const p = await context.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const host = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  p.setDefaultTimeout(10000)
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const shown = (n) => p.waitForFunction((n) => document.querySelectorAll('.project').length === n, n)
  const snap = async (name) => {
    if (process.env.LEAFSET_SHOTS) {
      await p.waitForTimeout(260)
      await p.screenshot({ path: '.cache/batch-' + name + '.png' })
    }
  }
  const rows = p.locator('.openProject')
  const selected = p.locator('.project[data-picked=true]')
  await p.goto(host + '/?demo=projects')
  await shown(3)
  assert.equal(await p.locator('header').evaluate((el) => el.getBoundingClientRect().left), 0)
  const portrait = () => p.locator('.avatar').innerHTML()
  const first = await portrait()
  await p.reload()
  await shown(3)
  assert.equal(first, await portrait())
  assert.equal(await p.locator('.selectProjects, .allProjects').count(), 0)
  await rows.first().click({ modifiers: ['Control'] })
  await rows.last().click({ modifiers: ['Shift'] })
  assert.equal(await selected.count(), 3)
  await click('Deselect all')
  assert.equal(await p.locator('.allProjects,.batchBar').count(), 0)
  await rows.first().hover()
  await p.locator('.pickProject').first().click()
  await rows.last().click()
  await snap('desktop')
  await click('Star selected')
  await click('Starred')
  await shown(2)
  await click('Gallery')
  await rows.first().click({ modifiers: ['Control'] })
  await p.keyboard.press('Control+a')
  assert.equal(await selected.count(), 2)
  const download = p.waitForEvent('download')
  await click('Export selected')
  const archive = await download
  const bundles = Object.values(unzipSync(new Uint8Array(await readFile(await archive.path()))))
  assert.equal(bundles.length, 2)
  for (const bytes of bundles) assert.ok(Object.keys(unzipSync(bytes)).some((n) => n.endsWith('.tex')))
  await click('Projects')
  await shown(3)
  await p.locator('.project .more').first().click()
  await p.getByRole('menuitem', { name: 'Select', exact: true }).click()
  await click('Select all')
  await click('Duplicate selected')
  await shown(6)
  await click('List')
  await p.getByLabel('Find a project').fill('copy')
  await shown(3)
  await p.locator('.project .more').first().click()
  await p.getByRole('menuitem', { name: 'Select', exact: true }).click()
  await click('Select all')
  for (const width of [320, 375, 390, 660, 768, 850, 1056, 1074, 1120, 1366, 1440, 1920]) {
    await p.setViewportSize({ width, height: 688 })
    await snap(width)
    assert.ok(
      await p.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect()
        const mid = (s, dim, span) => box(s)[dim] + box(s)[span] / 2
        const center = (s) => mid(s, 'x', 'width')
        const line = (s) => mid(s, 'y', 'height')
        return (
          Math.abs(line('.batchBar') - line('.projectHeading h1')) < 1 &&
          Math.abs(center('.allProjects') - center('.pickProject')) < 1 &&
          box('.batchBar').right <= box('.shelf').right &&
          (box('.batchBar').right <= box('.shelfTools').left + 1 ||
            box('.batchBar').bottom <= box('.shelfTools').top)
        )
      }),
      'Selection alignment at ' + width,
    )
    assert.deepEqual(
      await p.evaluate(() =>
        [...document.querySelectorAll('.screen,.shelf,.shelfTools,.batchBar,.libraryTools,.scroll')]
          .filter((x) => x.scrollWidth > x.clientWidth + 1)
          .map((x) => x.className),
      ),
      [],
      String(width),
    )
  }
  await p.setViewportSize({ width: 390, height: 720 })
  await click('Gallery')
  await snap('gallery')
  await click('Delete selected')
  await snap('delete')
  assert.equal(await p.locator('.deleteList li').count(), 3)
  await click('Cancel')
  assert.equal(await selected.count(), 3)
  await p.keyboard.press('Escape')
  assert.equal(await selected.count(), 0)
  await p.locator('.project .more').first().click()
  await p.getByRole('menuitem', { name: 'Select', exact: true }).click()
  await click('Select all')
  await click('Delete selected')
  await click('Delete permanently')
  await shown(0)
  await click('Clear search')
  await shown(3)
  await p.locator('.project .more').first().click()
  await p.getByRole('menuitem', { name: 'Select', exact: true }).click()
  await click('Select all')
  await click('Delete selected')
  // Another tab writes a new revision between selection and confirmation.
  const peer = await p.context().newPage()
  await peer.goto(host + '/?demo=projects')
  await peer.locator('.project').first().waitFor()
  await peer.evaluate(async () => {
    const { persist, library } = await import('/src/storage.ts')
    const items = await library(),
      last = items.at(-1)
    await persist({ ...last, revision: last.revision + 1 })
  })
  await click('Delete permanently')
  await p.getByRole('alert').filter({ hasText: 'another tab' }).waitFor()
  await p.reload()
  await shown(3)
  assert.deepEqual(errors, [])
  console.log(
    'Portrait, range and keyboard selection, ZIP round trip, mobile gallery, duplication, deletion and atomic conflict passed',
  )
} finally {
  await browser.close()
}
