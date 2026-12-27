import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
try {
  for (const width of [1536, 360]) {
    const context = await browser.newContext({ viewport: { width, height: 800 } })
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== host) return route.abort()
      if (url.pathname === '/api/session')
        return route.fulfill({ json: { status: 'disconnected', sharing: false } })
      if (url.pathname === '/api/repository') return route.fulfill({ status: 404 })
      return route.continue()
    })
    const start = async () => {
      const page = await context.newPage()
      page.setDefaultTimeout(5500)
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(host)
      await page.getByRole('button', { name: 'Continue locally' }).click()
      await page.locator('.library').waitFor()
      return page
    }
    const other = await start()
    const page = await start()
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    const choose = async (project, name) => {
      await click('Options for ' + project)
      await page.getByRole('menuitem', { name, exact: true }).click()
    }
    const expectNames = async (p, ...expected) => {
      const names = p.locator('.project .meta strong')
      await p.waitForFunction(
        (expected) =>
          JSON.stringify(
            [...document.querySelectorAll('.project .meta strong')].map((n) => n.textContent).sort(),
          ) === JSON.stringify(expected),
        expected.sort(),
      )
      assert.deepEqual((await names.allTextContents()).sort(), expected)
    }
    const projectName = page.getByLabel('Project name')
    const focusedName = page.locator('dialog input:focus')
    const drop = (file) =>
      page.evaluate((file) => {
        const dataTransfer = new DataTransfer()
        if (file) dataTransfer.items.add(new File(['Test'], 'sample.tex'))
        else dataTransfer.setData('text/plain', 'Example')
        const target = document.querySelector('dialog input') ?? document.querySelector('.shelf')
        target.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }))
      }, file)
    await click('New project')
    await focusedName.waitFor()
    await page.keyboard.insertText('Field notes')
    await drop(false)
    await drop(true)
    assert.equal(await projectName.inputValue(), 'Field notes')
    await click('Create project')
    await page.locator('.cm-content').first().waitFor()
    await click('Back to projects')
    await expectNames(page, 'Field notes')
    await choose('Field notes', 'Rename')
    await focusedName.waitFor()
    await page.keyboard.insertText('Draft')
    await click('Save')
    await expectNames(page, 'Draft')
    await drop(true)
    await focusedName.waitFor()
    assert.equal(await projectName.inputValue(), 'sample')
    await page.keyboard.press('Escape')
    await expectNames(page, 'Draft')
    for (const rejectRead of [false, true]) {
      await page.evaluate((rejectRead) => {
        const dataTransfer = new DataTransfer()
        const file = new File(['Old source'], 'old.tex')
        file.arrayBuffer = () =>
          new Promise((resolve, reject) => {
            window.finishRead = () => {
              if (rejectRead) reject(Error('Stale import error'))
              else resolve(new TextEncoder().encode('Old source').buffer)
            }
          })
        dataTransfer.items.add(file)
        document
          .querySelector('.shelf')
          .dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }))
      }, rejectRead)
      await page.getByText('Reading project…').waitFor()
      await page.keyboard.press('Escape')
      await click('New project')
      await projectName.fill('Fresh project')
      await page.evaluate(() => window.finishRead())
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      assert.equal(await projectName.inputValue(), 'Fresh project')
      assert.equal(await page.getByRole('alert').count(), 0)
      await page.keyboard.press('Escape')
    }
    await choose('Draft', 'Duplicate')
    await expectNames(page, 'Draft', 'Draft copy')
    const search = page.getByLabel('Find a project')
    await search.fill('copy')
    await expectNames(page, 'Draft copy')
    assert.ok(await page.getByRole('button', { name: 'Gallery' }).isVisible())
    await search.press('Tab')
    assert.ok(await page.getByLabel('Sort projects').evaluate((el) => el === document.activeElement))
    await search.fill('  MAIN.TeX ')
    const paths = page.locator('.openProject .matchPath:visible')
    for (const layout of ['List', 'Gallery']) {
      await click(layout)
      await expectNames(page, 'Draft', 'Draft copy')
      assert.deepEqual(await paths.allTextContents(), ['main.tex', 'main.tex'])
    }
    await search.fill('')
    assert.equal(await paths.count(), 0)
    await click('Star Draft')
    await click('Starred')
    await expectNames(page, 'Draft')
    await click('Projects')
    await click('Gallery')
    await choose('Draft copy', 'Delete')
    await click('Delete permanently')
    await expectNames(page, 'Draft')
    await page.reload()
    await expectNames(page, 'Draft')
    console.log(width, 'primary tab create, rename, duplicate, star, filter, delete and reload passed')
    await other.bringToFront()
    await expectNames(other, 'Draft')
    await other.getByRole('button', { name: 'Starred', exact: true }).click()
    await expectNames(other, 'Draft')
    await other.getByRole('button', { name: 'Leafset', exact: true }).click()
    await other.locator('.welcome').waitFor()
    await page.bringToFront()
    await choose('Draft', 'Delete')
    await click('Delete permanently')
    await page.getByText('Start your first project').waitFor()
    await other.bringToFront()
    await other.getByRole('button', { name: 'Continue locally', exact: true }).click()
    await other.locator('.library').waitFor()
    await expectNames(other)
    await other.getByRole('button', { name: 'Projects', exact: true }).click()
    await other.getByText('Start your first project').waitFor()
    await context.close()
    console.log(width, 'second tab reflected additions, stars and final delete')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
