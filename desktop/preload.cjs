const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('LeafsetDesktop', {
  checkUpdates: () => ipcRenderer.send('leafset:check-updates'),
})

// Menu and keyboard exits share the same save barrier. A renderer cannot forge
// the trusted keyboard event or access the close IPC through the public bridge.
window.addEventListener(
  'keydown',
  (event) => {
    if (
      event.isTrusted &&
      !event.repeat &&
      !event.altKey &&
      !event.shiftKey &&
      (process.platform === 'darwin' ? event.metaKey : event.ctrlKey) &&
      event.key.toLowerCase() === 'w'
    ) {
      event.preventDefault()
      ipcRenderer.send('leafset:close')
    }
  },
  true,
)
