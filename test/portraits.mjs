import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const context = await b.newContext({ viewport: { width: 1280, height: 790 } })
  const p = await context.newPage()
  const origin = 'http://127.0.0.1:' + (process.env.LEAFSET_DEV_PORT || 5187)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  const portrait = (page) => page.locator('.accountButton .avatar').innerHTML()
  // React can write the same SVG attributes in a different order on update and mount.
  const expectPortrait = (page, markup, selector = '.accountButton .avatar') =>
    page.waitForFunction(
      ({ selector, markup }) => {
        const template = document.createElement('template')
        template.innerHTML = markup
        return document
          .querySelector(selector)
          ?.firstElementChild?.isEqualNode(template.content.firstElementChild)
      },
      { selector, markup },
      { timeout: 5000 },
    )
  const choices = p.locator('.portraitGrid button')
  const change = () => click('Change profile picture')
  p.setDefaultTimeout(10000)
  await p.goto(origin + '/?demo=projects')
  await p.locator('.project').first().waitFor()
  const original = await portrait(p)
  const peer = await context.newPage()
  await peer.goto(origin + '/?demo=editor')
  await peer.locator('.cm-content').waitFor()
  await expectPortrait(peer, original)
  for (const tab of [p, peer]) {
    assert.equal(
      await tab.locator('.accountButton .avatar svg').evaluate((el) => el.getBoundingClientRect().width),
      28,
    )
  }
  await p.bringToFront()
  await click('Settings')
  await change()
  const names = () => choices.evaluateAll((buttons) => buttons.map((button) => button.title))
  assert.equal(new Set(await names()).size, 6)
  assert.equal(await p.locator('.portraitGrid button[aria-pressed=true]').count(), 1)
  const outlines = () =>
    choices.evaluateAll((buttons) =>
      buttons.map((button) => {
        const geometry = button.querySelector('.avatar svg > g').cloneNode(true)
        for (const node of [geometry, ...geometry.querySelectorAll('*')]) {
          for (const attr of ['fill', 'stroke', 'transform']) node.removeAttribute(attr)
        }
        return geometry.outerHTML
      }),
    )
  const colors = async () =>
    choices.evaluateAll((buttons) => buttons.map((b) => b.querySelector('circle').getAttribute('fill')))
  let recent = await names()
  let palette = await colors()
  const allNames = new Set(recent)
  const art = new Set(await outlines())
  for (let i = 0; i < 12; i++) {
    await click('Shuffle')
    const families = await names()
    const ink = await colors()
    assert.equal(new Set(families).size, 6)
    assert.equal(new Set(ink).size, 6)
    assert.ok(families.every((family) => !recent.includes(family)))
    assert.ok(ink.every((value, j) => value !== palette[j]))
    for (const family of families) allNames.add(family)
    for (const outline of await outlines()) {
      assert.ok(!art.has(outline), 'Previously seen geometry, excluding rotation and color')
      art.add(outline)
    }
    recent = families
    palette = ink
  }
  assert.ok(allNames.size >= 15)
  await expectPortrait(p, original)
  for (const width of [1280, 390, 320]) {
    await p.setViewportSize({ width, height: width === 320 ? 620 : 780 })
    await p.waitForTimeout(300)
    const issues = await p.locator('dialog').evaluate((d) => {
      const r = d.getBoundingClientRect()
      return (
        d.scrollWidth > d.clientWidth ||
        r.left < 0 ||
        r.right > innerWidth ||
        Array.from(d.querySelectorAll('.portraitGrid .avatar svg')).some((el) => {
          const box = el.getBoundingClientRect()
          return box.width < 28 || Math.abs(box.width - box.height) > 1 || box.right > r.right
        })
      )
    })
    if (process.env.LEAFSET_SHOTS)
      await p.locator('dialog').screenshot({ path: '.cache/avatar-' + width + '.png' })
    assert.equal(issues, false, String(width))
  }
  await choices.first().click()
  const saved = await portrait(p)
  await expectPortrait(p, saved, '.portraitToggle .avatar')
  assert.notEqual(saved, original)
  await expectPortrait(peer, saved)
  await click('Close')
  await p.reload()
  await expectPortrait(p, saved)
  await click('Settings')
  await change()
  await click('Restore original')
  await expectPortrait(p, original)
  await click('Close')
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.goto(origin + '/?demo=editor')
  await p.locator('.cm-content').waitFor()
  await click('Settings')
  await change()
  await p.locator('.portraitGrid button[aria-pressed=false]').first().click()
  await click('Close')
  assert.equal(await p.locator('.cm-content').count(), 1)
  assert.notEqual(await portrait(p), original)
  assert.deepEqual(errors, [])
  console.log(
    'Varied portrait geometry, Shuffle, sidebar sync, reload, restore, narrow layout and editor identity passed',
  )
} finally {
  await b.close()
}
