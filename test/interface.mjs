import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const host = 'http://127.0.0.1:' + (process.env.LEAFSET_PORT || 4173)
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ reducedMotion: 'reduce' })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 100))
})
p.setDefaultTimeout(4500)
const button = (name) => p.getByRole('button', { name, exact: true }).last()
const click = (name) => button(name).click()
const photo = async (id) => {
  await p.screenshot({ path: '.cache/check-' + id + '.png' })
}
async function check(width, step) {
  const issues = await p.evaluate(() => {
    const found = []
    for (const el of document.querySelectorAll(
      'header, .shelf, .shelfTools, .templateGrid, .openProject,.composer>.row, .tools,.tabs,.dialogBody, .phoneNav,.actionMenu, .editing,.preview',
    )) {
      const box = el.getBoundingClientRect()
      if (!box.width) continue
      if (box.left < -1 || box.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
        found.push([el.className, box.left, box.right, el.scrollWidth - el.clientWidth])
    }
    return found
  })
  if (issues.length) errors.push([width, step, issues])
}
try {
  await p.route('**/api/session', (r) => r.fulfill({ json: { sharing: false, status: 'disconnected' } }))
  for (const width of [320, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: width === 320 ? 640 : 800 })
    await p.goto(host)
    await p.evaluate(async () => {
      sessionStorage.clear()
      await document.fonts.ready
    })
    await p.reload()
    const art = p.locator('.sky')
    assert.equal(
      await p.evaluate(() =>
        [document.documentElement, document.body, document.querySelector('.welcome')].some(
          (el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
        ),
      ),
      false,
    )
    await p.waitForFunction(() => document.querySelector('.sky canvas:last-child')?.width >= innerWidth)
    const frame = await art.boundingBox()
    assert.ok(frame.width >= width && frame.height >= p.viewportSize().height)
    await p.mouse.move(width - 2, 4)
    assert.equal(await art.evaluate((el) => getComputedStyle(el).transform), 'none')
    await click('Continue locally')
    await check(width, 'library')
    if (width === 320) await photo('first')
    await click('Settings')
    await check(width, 'settings')
    await click('Close')
    if (width === 320) await click('Research paper')
    else {
      await click('New project')
      await click('Research paper')
    }
    await p
      .getByRole('textbox', { name: 'Project name', exact: true })
      .fill('Test ' + width + ' — Research on long project names in academic publications')
    await check(width, 'create')
    await click('Create project')
    await p.locator('.cm-content').waitFor()
    await check(width, 'editor')
    if (width === 320 || width === 1440) await photo('editor' + width)
    assert.equal(await p.locator('.chatIntro').isVisible(), false)
    if (width < 850) {
      await click('Chat')
      await click('Tighten the writing')
      assert.equal(await p.getByLabel('Message Leafset').inputValue(), 'Tighten the writing')
      await check(width, 'chat')
      await click('PDF')
      await check(width, 'PDF')
      await click('Source')
    } else {
      const handle = p.getByRole('separator', { name: 'Source width' })
      await handle.press('ArrowRight')
      assert.equal(await handle.getAttribute('aria-valuenow'), '51')
      await handle.press('Enter')
    }
    if (width <= 1050) await click('Toggle files')
    await click('Manage main.tex')
    await p.getByRole('menuitem', { name: 'Rename file' }).waitFor()
    await check(width, 'file menu')
    await p.keyboard.press('Escape')
    if (await p.locator('.scrim').isVisible()) await click('Close files')
    await click('Project settings')
    await p.getByLabel('Compiler').selectOption('XeLaTeX')
    assert.equal(await p.getByLabel('Compiler').inputValue(), 'XeLaTeX')
    if (width === 1440) await photo('settings')
    await check(width, 'project settings')
    await click('Close')
    await click('Back to projects')
    await click('List')
    await check(width, 'list')
    if (width === 1440) await photo('list')
    await click('Gallery')
    await check(width, 'gallery')
    if (width === 1440) await photo('gallery')
    await p.locator('.project .more').first().press('ArrowDown')
    await p.getByRole('menuitem', { name: 'Rename' }).waitFor()
    await check(width, 'project actions')
    await p.keyboard.press('ArrowDown')
    assert.equal(await p.locator(':focus').innerText(), 'Duplicate')
    await p.keyboard.press('Escape')
    console.log('Checked', width)
  }
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(errors)
  await photo('failure')
  throw e
} finally {
  await b.close()
}
