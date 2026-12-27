import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { currentWeb } from './updates.mjs'
import { pruneUpdates, updater } from './install.mjs'

app.setName('Leafset')
app.setAppUserModelId('app.leafset.desktop')
app.enableSandbox()
const port = 4174
const origin = 'http://127.0.0.1:' + port
const secure = {
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  webSecurity: true,
  webviewTag: false,
}
const isApp = (url) => URL.canParse(url) && new URL(url).origin === origin
const external = (url) => {
  if (!URL.canParse(url)) return
  const parsed = new URL(url)
  if (parsed.protocol === 'https:' && !parsed.username && !parsed.password)
    void shell.openExternal(parsed.href).catch(() => {})
}

function permissions(ses, token) {
  ses.webRequest.onBeforeSendHeaders((details, respond) => {
    const headers = details.requestHeaders
    for (const header of Object.keys(headers))
      if (header.toLowerCase() === 'x-leafset-desktop') delete headers[header]
    if (isApp(details.url)) headers['X-Leafset-Desktop'] = token
    respond({ requestHeaders: headers })
  })
  const local = new Set(['clipboard-sanitized-write', 'fullscreen', 'persistent-storage', 'fileSystem'])
  ses.setPermissionCheckHandler(
    (contents, permission, requestingOrigin) =>
      isApp(requestingOrigin) && (local.has(permission) || permission === 'media'),
  )
  ses.setPermissionRequestHandler(async (contents, permission, callback, details) => {
    if (!contents || !isApp(contents.getURL()) || !isApp(details.requestingUrl)) return callback(false)
    if (
      permission === 'media' &&
      details.mediaTypes?.length === 1 &&
      details.mediaTypes[0] === 'audio'
    ) {
      const result = await dialog.showMessageBox({
        message: 'Allow Leafset to use your microphone for dictation?',
        buttons: ['Allow', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
      })
      return callback(result.response === 0)
    }
    callback(local.has(permission))
  })
}

function navigation(window) {
  const contents = window.webContents
  contents.on('will-navigate', (event, url) => {
    if (isApp(url)) return
    event.preventDefault()
    external(url)
  })
  contents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || isApp(url))
      return {
        action: 'allow',
        overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: secure },
      }
    external(url)
    return { action: 'deny' }
  })
  // A provider popup may visit HTTPS authentication pages but cannot use the
  // preload bridge, spawn windows, or navigate to local files and custom schemes.
  contents.on('did-create-window', (child) => {
    const guard = (event, url) => {
      if (!isApp(url) && !url.startsWith('https://') && url !== 'about:blank') event.preventDefault()
    }
    child.webContents.on('will-navigate', guard)
    child.webContents.on('will-redirect', guard)
    child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  })
}

function closing(window, server) {
  let closing = false
  let saved = false
  async function closeSafely(beforeExit) {
    if (closing || window.isDestroyed()) return
    closing = true
    try {
      const content = window.webContents
      window.setEnabled(false)
      let ok = content.isCrashed()
      if (!ok) {
        ok = await Promise.race([
          content
            .executeJavaScript('Promise.resolve(window.flushLeafsetProjects?.() ?? true)')
            .catch(() => false),
          new Promise((resolve) => setTimeout(() => resolve(false), 10000).unref()),
        ])
      }
      if (!ok) {
        window.setEnabled(true)
        const result = await dialog.showMessageBox(window, {
          type: 'warning',
          message: 'Leafset couldn’t confirm your last save.',
          detail: 'Keep editing to export a backup or retry. Closing now may discard changes.',
          buttons: ['Keep editing', 'Close without saving'],
          defaultId: 0,
          cancelId: 0,
        })
        if (result.response !== 1) return
      }
      await beforeExit?.()
      saved = true
      session.defaultSession.flushStorageData()
      server.close()
      server.closeAllConnections()
      window.destroy()
      app.quit()
    } finally {
      if (!saved && !window.isDestroyed()) window.setEnabled(true)
      closing = false
    }
  }
  window.on('close', (event) => {
    if (saved) return
    event.preventDefault()
    void closeSafely()
  })
  return closeSafely
}

async function start() {
  await app.whenReady()
  process.env.LEAFSET_PORT = String(port)
  process.env.VITE_LEAFSET_REPOSITORY = 'https://github.com/aryan-astra/Leafset'
  const { startDesktop, server } = await import('./server.mjs')
  const profile = app.getPath('userData')
  const dir = join(profile, 'updates')
  const { version, leafsetRuntime } = JSON.parse(await readFile(join(app.getAppPath(), 'package.json')))
  const key = await readFile(join(app.getAppPath(), 'update-key.pub'))
  const installed = await currentWeb(dir, { version, runtime: leafsetRuntime }, key)
  await pruneUpdates(dir, installed.version)
  const token = randomUUID()
  const bound = await startDesktop({
    token,
    resources: process.resourcesPath,
    web: installed.web,
    configDir: pathToFileURL(join(profile, 'private') + sep),
  })
  if (bound !== origin) throw Error('Unexpected desktop address.')
  permissions(session.defaultSession, token)
  const window = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 360,
    minHeight: 360,
    show: false,
    backgroundColor: '#131314',
    autoHideMenuBar: true,
    title: 'Leafset',
    webPreferences: { ...secure, preload: join(app.getAppPath(), 'preload.cjs') },
  })
  navigation(window)
  const closeSafely = closing(window, server)
  const checkUpdates = updater(window, dir, installed, key, closeSafely)
  const trusted = (event) =>
    event.sender === window.webContents &&
    event.senderFrame === window.webContents.mainFrame &&
    isApp(event.senderFrame.url)
  ipcMain.on('leafset:close', (event) => {
    if (trusted(event)) void closeSafely()
  })
  ipcMain.on('leafset:check-updates', (event) => {
    if (trusted(event)) checkUpdates()
  })
  const mac = process.platform === 'darwin'
  const update = { label: 'Check for updates…', click: checkUpdates }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac
        ? [
            {
              label: 'Leafset',
              submenu: [
                { role: 'about' },
                update,
                { type: 'separator' },
                { role: 'hide' },
                { role: 'quit' },
              ],
            },
          ]
        : []),
      { label: 'File', submenu: [{ role: 'close' }] },
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { role: 'togglefullscreen' },
        ],
      },
      {
        label: 'Help',
        submenu: [
          ...(!mac ? [update] : []),
          {
            label: 'Leafset on GitHub',
            click: () => external('https://github.com/aryan-astra/Leafset'),
          },
        ],
      },
    ]),
  )
  app.on('second-instance', () => {
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
  })
  window.once('ready-to-show', () => window.show())
  await window.loadURL(origin + '/')
}

// Some AppImage launchers add --no-sandbox when the distribution blocks
// user namespaces. Do not open documents with renderer isolation disabled.
if (app.commandLine.hasSwitch('no-sandbox')) {
  dialog.showErrorBox(
    'Leafset needs the Chromium sandbox',
    process.platform === 'linux'
      ? 'This desktop cannot start the sandbox. On Ubuntu or Debian, use the Leafset .deb package.'
      : 'Open Leafset without the sandbox override.',
  )
  app.exit(1)
} else if (!app.requestSingleInstanceLock()) app.quit()
else
  start().catch((error) => {
    dialog.showErrorBox(
      'Leafset could not start',
      error.code === 'EADDRINUSE'
        ? 'Local port 4174 is in use. Close the other application using it, then reopen Leafset. Your projects are still on this computer.'
        : 'The workspace could not load. Reinstall Leafset without removing its application data.',
    )
    console.error('Leafset startup failed:', error.code ?? error.name)
    app.exit(1)
  })
