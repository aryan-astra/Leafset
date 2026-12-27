import assert from 'node:assert/strict'
import { _android as android } from 'playwright'
import { execFileSync } from 'node:child_process'

// Limit every native operation to the clean virtual device created by Actions.
const serial = 'emulator-5554'
const pkg = 'app.leafset'
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.LEAFSET_TEST_AVD !== 'leafset-ci')
  throw Error('Run this check on the dedicated Leafset Actions emulator.')
const adb = (...args) =>
  execFileSync('adb', ['-s', serial, ...args], { encoding: 'utf8', timeout: 90000 }).trim()
assert.equal(adb('emu', 'avd', 'name').split(/\r?\n/)[0], 'leafset-ci')
assert.equal(adb('shell', 'settings', 'get', 'global', 'airplane_mode_on'), '1')

const title = 'Offline Android paper'
const text = 'Typeset on Android'
async function check(restart) {
  console.log(restart ? 'Starting the offline app again' : 'Connecting to the fresh Android app')
  const [device, ...others] = await android.devices({ omitDriverInstall: true })
  assert.equal(device?.serial(), serial)
  assert.equal(others.length, 0)
  let page
  try {
    adb('shell', 'am', 'start', '-W', '-n', pkg + '/.MainActivity')
    const web = await device.webView({ pkg }, { timeout: 60000 })
    page = await web.page()
    page.setDefaultTimeout(45000)
    console.log('WebView', await page.evaluate(() => navigator.userAgent))
    const errors = []
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error('WebView error', e.message.slice(0, 240))
    })
    page.on('requestfailed', (request) => {
      if (request.url().startsWith('https://appassets.androidplatform.net/'))
        console.warn(
          'Local resource failed',
          new URL(request.url()).pathname,
          request.failure()?.errorText,
        )
    })
    const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
    await click('Continue locally')
    assert.equal(new URL(page.url()).origin, 'https://appassets.androidplatform.net')
    assert.equal(await page.evaluate(() => typeof window.LeafsetAndroid?.postMessage), 'function')
    await page.locator('.library').waitFor()
    const editor = page.locator('.cm-content').first()
    if (restart) {
      const project = page.locator('.openProject').filter({ hasText: title })
      await project.waitFor()
      console.log('Found the saved Android paper after process restart')
      await project.click()
      await editor.waitFor()
      assert.match(await editor.innerText(), /Typeset on Android/)
      console.log('Android reopened the local edit after stopping and restarting offline')
    } else {
      await click('New project')
      await page.getByLabel('Project name').fill(title)
      await click('Create project')
      await editor.focus()
      await page.keyboard.press('Control+a')
      await page.keyboard.insertText(
        '\\documentclass{article}\n\\begin{document}\n' + text + '\n\\end{document}',
      )
      await editor.evaluate((node) => node.blur())
      await click('Build PDF')
      console.log('Requested an offline PDF build')
      const failure = page
        .locator('.problem, .pdfscroll .notice, .pdfscroll .page[data-error]:not([data-error=""])')
        .first()
      await page.locator('.page canvas').first().or(failure).first().waitFor({ timeout: 240000 })
      if (await failure.isVisible())
        throw Error((await failure.getAttribute('data-error')) || (await failure.innerText()))
      await page
        .locator('.textLayer')
        .filter({ hasText: /Typeset\s*on\s*Android/ })
        .first()
        .waitFor()
      console.log('Verified selectable PDF text')
      await click('Back to projects')
      await page.locator('.openProject').waitFor()
      console.log('Android built and rendered the expected PDF fully offline')
    }
    assert.deepEqual(errors, [])
  } catch (error) {
    console.error(
      'Synthetic test screen',
      await page
        ?.locator('body')
        .innerText({ timeout: 3000 })
        .then((s) => s.slice(0, 800))
        .catch(() => 'unavailable'),
    )
    throw error
  } finally {
    console.log('Closing WebView test connection')
    await device.close()
  }
}

await check(false)
adb('shell', 'am', 'force-stop', pkg)
await check(true)
console.log('Android checks complete')
