import { app, dialog, shell } from 'electron'
import { mkdir, mkdtemp, chmod, copyFile, lstat, rename, rm, readdir } from 'node:fs/promises'
import { constants } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { activateWeb, desktopTarget, download, latest } from './updates.mjs'

export function updater(window, dir, installed, key, closeSafely) {
  let busy = false
  let showStatus = false
  let confirmingCancel = false
  let pending
  let ready = false
  const notify = (message, detail, buttons = ['OK'], defaultId = 0) =>
    dialog.showMessageBox(window, {
      title: 'Leafset updates',
      type: 'info',
      message,
      detail,
      buttons,
      cancelId: buttons.length - 1,
      defaultId,
      noLink: true,
    })

  async function install(file) {
    if (process.platform === 'win32') {
      const child = spawn(file, ['--updated'], { detached: true, stdio: 'ignore', windowsHide: true })
      await once(child, 'spawn')
      child.unref()
    } else if (process.platform === 'linux' && process.env.APPIMAGE) {
      const path = process.env.APPIMAGE
      if (!path?.endsWith('.AppImage') || !(await lstat(path)).isFile())
        throw Error('Open the installed AppImage to update it.')
      // Stage on the same filesystem, never truncate the running executable.
      const tmp = join(dirname(path), '.leafset-' + randomUUID() + '.AppImage')
      await copyFile(file, tmp, constants.COPYFILE_EXCL)
      try {
        await chmod(tmp, 0o755)
        await rename(tmp, path)
      } finally {
        await rm(tmp, { force: true })
      }
      app.relaunch({ execPath: path, args: [] })
    } else {
      const problem = await shell.openPath(file)
      if (problem) throw Error('Could not open the system installer.')
    }
  }

  async function check(manual = false) {
    if (window.isDestroyed()) return
    if (busy) {
      if (manual && pending && !confirmingCancel) {
        const download = pending
        confirmingCancel = true
        try {
          const { response } = await notify(
            'Downloading a verified update from GitHub.',
            'You can keep working while the download finishes.',
            ['Cancel download', 'Keep downloading'],
            1,
          )
          if (response === 0 && pending === download) download.abort()
        } finally {
          confirmingCancel = false
        }
      } else if (manual) showStatus = true
      return
    }
    busy = true
    showStatus = manual
    let downloading = false
    let staging
    try {
      if (ready) {
        if (manual) await notify('An update is ready.', 'Restart Leafset to finish installing it.')
        return
      }
      const target = desktopTarget(process.platform, process.arch, process.env.APPIMAGE)
      const result = await latest(installed, target, key)
      if (window.isDestroyed()) return
      if (!result) {
        if (showStatus) await notify('You’re up to date.', 'Leafset ' + installed.version)
        return
      }
      const { asset, envelope } = result
      const size = (asset.size / 1048576).toFixed(1)
      const { response } = await notify(
        'Leafset ' + asset.version + ' is available.',
        'Download ' +
          size +
          ' MB from GitHub Releases? ' +
          (asset.web
            ? 'This update reuses your installed compiler.'
            : 'This release includes a new desktop runtime.'),
        ['Download', 'Later'],
      )
      if (response !== 0) return
      downloading = true
      pending = new AbortController()
      await mkdir(dir, { recursive: true })
      staging = await mkdtemp(join(dir, 'fetch-'))
      const file = join(staging, asset.name)
      await download(asset, file, {
        signal: AbortSignal.any([pending.signal, AbortSignal.timeout(30 * 60 * 1000)]),
        progress: (fraction) => {
          if (!window.isDestroyed()) window.setProgressBar(fraction)
        },
      })
      pending = undefined
      if (window.isDestroyed()) return
      window.setProgressBar(-1)
      if (asset.web) {
        await activateWeb(dir, asset, file, envelope)
        ready = true
        const choice = await notify(
          'Leafset ' + asset.version + ' is ready.',
          'Your projects will be saved before Leafset closes.',
          ['Restart now', 'Next launch'],
        )
        if (choice.response === 0) await closeSafely(() => app.relaunch({ args: [] }))
      } else {
        const mac = process.platform === 'darwin'
        const deb = target === 'linux-x64-deb'
        const choice = await notify(
          'Download verified.',
          mac
            ? 'Leafset will close. Drag the new app into Applications and confirm replacement in Finder.'
            : deb
              ? 'Leafset will close. Confirm the update in your system package installer.'
              : 'Save your work, close Leafset and install the update.',
          [mac ? 'Open disk image' : 'Install update', 'Cancel'],
        )
        if (choice.response === 0) {
          await closeSafely(async () => {
            await install(file)
            // The system installer may need the verified file after Leafset exits.
            staging = undefined
          })
        }
      }
    } catch {
      if ((showStatus || downloading) && !pending?.signal.aborted && !window.isDestroyed())
        await notify(
          downloading ? 'The update could not be installed.' : 'Could not check for updates.',
          'Your installed copy is unchanged. Check your connection and available space, then try again in Settings.',
        )
    } finally {
      if (!window.isDestroyed()) window.setProgressBar(-1)
      if (staging) await rm(staging, { recursive: true, force: true }).catch(() => {})
      pending = undefined
      busy = false
    }
  }

  window.once('closed', () => pending?.abort())
  const timer = setInterval(() => void check(), 12 * 60 * 60 * 1000)
  timer.unref()
  window.once('closed', () => clearInterval(timer))
  setTimeout(() => void check(), 8000).unref()
  return () => void check(true)
}

export async function pruneUpdates(dir, version) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const item of entries) {
    const old =
      item.isFile() &&
      /^Leafset-\d+\.\d+\.\d+-desktop\.web\.gz$/.test(item.name) &&
      item.name !== 'Leafset-' + version + '-desktop.web.gz'
    if (old || (item.isDirectory() && /^fetch-[\w-]{6}$/.test(item.name)))
      await rm(join(dir, item.name), { recursive: item.isDirectory(), force: true }).catch(() => {})
  }
}
