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
p.setDefaultTimeout(14000)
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
    for (const svg of document.querySelectorAll('button > svg:only-child')) {
      const parent = svg.parentElement
      if (parent.textContent.trim() || parent.matches('.openProject')) continue
      const outer = parent.getBoundingClientRect(),
        inner = svg.getBoundingClientRect()
      if (!inner.width || !outer.width || !parent.checkVisibility()) continue
      const delta = [
        (outer.left + outer.right - inner.left - inner.right) / 2,
        (outer.top + outer.bottom - inner.top - inner.bottom) / 2,
      ]
      if (delta.some((d) => Math.abs(d) > 1))
        found.push([parent.ariaLabel || parent.title || parent.className, ...delta])
    }
    for (const el of document.querySelectorAll(
      'dialog button,dialog label,.composer>.row>button,.connectStack,.setting',
    )) {
      if (
        el.clientWidth &&
        el.scrollWidth > el.clientWidth + 2 &&
        getComputedStyle(el).textOverflow !== 'ellipsis'
      )
        found.push([el.outerHTML.slice(0, 64), el.scrollWidth - el.clientWidth])
    }
    const rows = Array.from(
      document.querySelectorAll(
        '.preferences .setting > svg:first-child, .preferences .ruleSet summary > svg:first-child',
      ),
    )
    const edges = rows.map((el) => el.getBoundingClientRect().left)
    if (Math.max(...edges) - Math.min(...edges) > 1) found.push(['settings icon column', ...edges])
    return found
  })
  if (issues.length) errors.push([width, step, issues])
}
try {
  await p.route('**/api/repository', (r) => r.fulfill({ json: {} }))
  await p.route('**/api/storage/config', (r) => r.fulfill({ json: { providers: [] } }))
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
    const donation = p.getByRole('link', { name: 'Support me' })
    assert.equal(await donation.getAttribute('href'), 'https://buymeacoffee.com/ryanlovescaffeine')
    if (width === 320)
      for (const title of ['Privacy', 'Terms']) {
        await p.getByRole('link', { name: title, exact: true }).click()
        await p.getByRole('heading', { name: title, exact: true }).waitFor()
        assert.equal(p.url(), host + '/' + title.toLowerCase())
        assert.equal(await p.locator('dialog').count(), 0)
        await p.goBack()
      }
    await click('Continue locally')
    await donation.waitFor()
    await check(width, 'library')
    if (width === 320) await photo('first')
    await click('Settings')
    await check(width, 'settings')
    await p.locator('.ruleSet summary').click()
    await check(width, 'routing')
    if (width === 320 || width === 1440) await photo('preferences' + width)
    await click('AI connections')
    await check(width, 'connections')
    if (width === 320 || width === 1440) await photo('connections' + width)
    await p.getByRole('combobox', { name: 'Provider' }).selectOption('OpenRouter')
    await check(width, 'OpenRouter')
    await click('Close')
    await click('Settings')
    await p.locator('button.setting').filter({ hasText: 'Storage' }).click()
    for (const service of ['Dropbox', 'Google Drive']) {
      const summary = p.getByRole('button', { name: service, exact: true })
      await summary.click()
      assert.equal(await summary.getAttribute('aria-expanded'), 'true')
      assert.equal(await p.locator('.manualBackup[open]').count(), 0)
      await check(width, service)
      if (service !== 'Google Drive') await summary.click()
    }
    if (width === 320 || width === 1440) await photo('drive' + width)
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
    await click('Whiteboard to LaTeX')
    await check(width, 'whiteboard')
    await click('Close')
    await click('Collaborate')
    await check(width, 'collaboration')
    await p.locator('dialog summary').click()
    await check(width, 'network options')
    if (width === 320 || width === 1440) await photo('collaboration' + width)
    await click('Close')
    if (width === 320 || width === 1440) await photo('editor' + width)
    assert.equal(await p.locator('.chatIntro').isVisible(), false)
    if (width <= 850) {
      await click('Chat')
      if (width === 320) {
        await p.setViewportSize({ width: 640, height: 320 })
        await check(640, 'landscape chat')
        const composer = await p.locator('.composer').boundingBox()
        assert.ok(composer.y + composer.height <= 320, 'Keep the message field and send button visible')
        await click('Workspace actions')
        await click('Close')
        await p.setViewportSize({ width, height: 640 })
      }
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
      if (width === 1024) await p.setViewportSize({ width: 851, height: 800 })
      for (const [key, value] of [
        ['Home', '34'],
        ['End', '66'],
        ['Enter', '49'],
      ]) {
        await handle.press(key)
        assert.equal(await handle.getAttribute('aria-valuenow'), value)
        await check(p.viewportSize().width, 'divider ' + key)
        assert.ok((await p.locator('.projectName').boundingBox()).width > 50)
        await button('Project settings').click({ trial: true })
      }
      if (width === 1024) await p.setViewportSize({ width, height: 800 })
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
    await click('Local agent · MCP')
    await check(width, 'local agent')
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
  console.log(JSON.stringify(errors).slice(0, 800))
  await import('node:fs').then((fs) => fs.writeFileSync('.cache/alignment.json', JSON.stringify(errors)))
  await photo('failure')
  throw e
} finally {
  await b.close()
}
