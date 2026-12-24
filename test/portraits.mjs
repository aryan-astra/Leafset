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
  const choices = p.locator('.portraitGrid button')
  const change = () => click('Change profile picture')
  p.setDefaultTimeout(10000)
  await p.goto(origin + '/?demo=projects')
  await p.locator('.project').first().waitFor()
  const original = await portrait(p)
  const peer = await context.newPage()
  await peer.goto(origin + '/?demo=editor')
  await peer.locator('.cm-content').waitFor()
  assert.equal(await portrait(peer), original)
  for (const tab of [p, peer]) {
    assert.equal(
      await tab.locator('.accountButton .avatar svg').evaluate((el) => el.getBoundingClientRect().width),
      28,
    )
  }
  await p.bringToFront()
  await click('Settings')
  await change()
  assert.deepEqual(await choices.evaluateAll((buttons) => buttons.map((button) => button.title)), [
    'Orbits',
    'Phyllotaxis',
    'Lissajous',
    'Harmonics',
    'Contours',
    'Spirals',
  ])
  assert.equal(await p.locator('.portraitGrid button[aria-pressed=true]').count(), 1)
  const grid = () => choices.evaluateAll((buttons) => buttons.map((b) => b.innerHTML))
  const first = await grid()
  await click('Shuffle')
  const next = await grid()
  assert.notDeepEqual(first, next)
  const colors = async () =>
    choices.evaluateAll((buttons) => buttons.map((b) => b.querySelector('circle').getAttribute('fill')))
  let recent = await colors()
  for (let i = 0; i < 4; i++) {
    await click('Shuffle')
    const ink = await colors()
    assert.ok(ink.every((value, j) => value !== recent[j]))
    recent = ink
  }
  assert.equal(await portrait(p), original)
  assert.equal(
    new Set(
      await choices.evaluateAll((buttons) =>
        buttons.map((b) => b.querySelector('circle').getAttribute('fill')),
      ),
    ).size,
    6,
  )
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
  await click('Contours')
  const saved = await portrait(p)
  assert.equal(saved, await p.locator('.portraitToggle .avatar').innerHTML())
  assert.notEqual(saved, original)
  await peer.waitForFunction(
    (s) => document.querySelector('.accountButton .avatar')?.innerHTML === s,
    saved,
    { timeout: 5000 },
  )
  await click('Close')
  await p.reload()
  assert.equal(await portrait(p), saved)
  await click('Settings')
  await change()
  await click('Restore original')
  assert.equal(await portrait(p), original)
  await click('Close')
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.goto(origin + '/?demo=editor')
  await p.locator('.cm-content').waitFor()
  await click('Settings')
  await change()
  await click('Spirals')
  await click('Close')
  assert.equal(await p.locator('.cm-content').count(), 1)
  assert.equal((await p.locator('.accountButton .avatar path').count()) >= 3, true)
  assert.deepEqual(errors, [])
  console.log(
    'Six portrait families, unique inks, Shuffle, sidebar sync, reload, restore, narrow layout and editor identity passed',
  )
} finally {
  await b.close()
}
