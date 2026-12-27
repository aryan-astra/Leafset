import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { access, mkdtemp, readdir, rm } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

const output = resolve('.cache/packages')
const exe =
  process.argv[2] ||
  join(
    output,
    {
      win32: 'win-unpacked/Leafset.exe',
      linux: 'linux-unpacked/leafset',
      darwin: (process.arch === 'arm64' ? 'mac-arm64' : 'mac') + '/Leafset.app/Contents/MacOS/Leafset',
    }[process.platform],
  )
await access(exe)
const profile = await mkdtemp(join(tmpdir(), 'leafset-smoke-'))
const env = { ...process.env }
for (const key of Object.keys(env))
  if (/TOKEN|KEY|SECRET|CREDENTIAL|PASS|^ELECTRON_RUN_AS_NODE/i.test(key)) delete env[key]
const origin = 'http://127.0.0.1:4174'
const marker = 'Verified after restart'
async function run(restart) {
  const app = spawn(
    exe,
    [
      '--user-data-dir=' + profile,
      '--remote-debugging-port=0',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-gpu',
      '--disable-background-networking',
    ],
    { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const exited = once(app, 'exit')
  let logs = ''
  for (const stream of [app.stderr, app.stdout])
    stream.on('data', (data) => {
      logs = (logs + data).slice(-8192)
    })
  let browser
  try {
    const until = Date.now() + 60000
    const ws = () =>
      logs.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)/)?.[1]
    while (!ws() && Date.now() < until && app.exitCode === null) await delay(125)
    if (!ws()) throw Error('Packaged app failed to start: ' + logs.slice(-1200))
    browser = await chromium.connectOverCDP(ws(), { timeout: 30000 })
    const context = browser.contexts()[0]
    const page = context.pages()[0] || (await context.waitForEvent('page', { timeout: 45000 }))
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      return url.origin === origin || !url.protocol.startsWith('http') ? route.continue() : route.abort()
    })
    page.setDefaultTimeout(45000)
    await page.waitForURL(origin + '/', { waitUntil: 'domcontentloaded' })
    assert.ok((await readdir(profile)).length, 'profile is not isolated')
    assert.equal(await page.evaluate(() => typeof window.LeafsetDesktop?.checkUpdates), 'function')
    assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
    assert.equal(
      (await fetch(origin + '/')).status,
      403,
      'unrelated browsers must not access the app port',
    )
    const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
    await click('Continue locally')
    await page.locator('.library').waitFor()
    const editor = page.locator('.cm-content').first()
    if (!restart) {
      assert.equal(await page.locator('.openProject').count(), 0)
      await click('New project')
      await page.getByLabel('Project name').fill('Offline smoke')
      await click('Create project')
      await editor.waitFor()
      await editor.focus()
      await page.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a')
      await page.keyboard.insertText(
        '\\documentclass{article}\n\\begin{document}\nOffline typesetting\n\\end{document}',
      )
      await click('Build PDF')
      const failure = page.locator('.problem')
      await page.locator('.page canvas').first().or(failure).first().waitFor({ timeout: 240000 })
      if (await failure.isVisible()) throw Error(await failure.innerText())
      await page
        .locator('.textLayer')
        .filter({ hasText: /Offline\s*typesetting/ })
        .first()
        .waitFor()
      console.log('Packaged PDF rendered without external web access')
      await editor.focus()
      await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End')
      await page.keyboard.insertText('\n% ' + marker)
    } else {
      await page.locator('.openProject').click()
      await editor.waitFor()
      assert.match(await editor.innerText(), new RegExp(marker))
      await click('Build PDF')
      await page.locator('.page canvas').first().waitFor({ timeout: 240000 })
      await page
        .locator('.textLayer')
        .filter({ hasText: /Offline\s*typesetting/ })
        .first()
        .waitFor()
      console.log('Packaged close, persistence and repeat offline build passed')
    }
    assert.deepEqual(errors, [])
    // Close the native window while the last keystrokes are still pending.
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+w' : 'Control+w').catch(() => {})
    // A connected debugging client can hold the browser process open.
    await browser.close()
    browser = undefined
    const result = await Promise.race([exited, delay(60000, undefined, { ref: false })])
    assert.equal(result?.[0], 0, 'app did not close cleanly')
  } catch (error) {
    console.error('Last app output:', logs.slice(-1200))
    console.error(
      'Content:',
      await browser
        ?.contexts()[0]
        ?.pages()[0]
        ?.locator('body')
        .innerText({ timeout: 2500 })
        .then((t) => t.slice(0, 650))
        .catch(() => 'unavailable'),
    )
    throw error
  } finally {
    await browser?.close().catch(() => {})
    if (app.exitCode === null) {
      app.kill()
      await exited
    }
  }
}
try {
  await run(false)
  await run(true)
} finally {
  await rm(profile, { force: true, recursive: true, maxRetries: 6, retryDelay: 500 })
}
