import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { BrowserWindow, Menu, app, powerMonitor, session } from 'electron'
import type { FormatOptions } from '../core/vault-format'
import type { AppEvent } from '../shared/api'
import { type Translate, resolveLocale, translate } from '../shared/i18n'
import { AutoLock } from './autolock'
import { SecretClipboard } from './clipboard'
import { Config } from './config'
import { deriveInWorker } from './derive'
import { registerIpc } from './ipc'
import { VaultService } from './vault-service'

const here = fileURLToPath(new URL('.', import.meta.url))
// Los ganchos de prueba no existen en la app instalada.
const testDir = app.isPackaged ? undefined : process.env.BOVEDA_TEST_DIR
const devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL
if (testDir) {
  mkdirSync(join(testDir, 'datos'), { recursive: true })
  app.setPath('userData', join(testDir, 'datos'))
}
const testFormat: FormatOptions = testDir
  ? { kdf: { alg: 'argon2id13', memBytes: 1024 * 1024, ops: 1 }, limits: { minMem: 8192, maxMem: 2 ** 30, minOps: 1, maxOps: 10 } }
  : {}

app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
app.enableSandbox()

let win: BrowserWindow | null = null

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  void app.whenReady().then(start)
}

function start() {
  Menu.setApplicationMenu(null)
  const page = join(here, '../renderer/index.html')
  const pageUrl = devUrl ? new URL('/', devUrl).href : pathToFileURL(page).href

  const ses = session.defaultSession
  ses.setPermissionRequestHandler((_w, _p, done) => done(false))
  ses.setPermissionCheckHandler(() => false)
  ses.setSpellCheckerEnabled(false)
  ses.webRequest.onBeforeRequest((r, done) => {
    const url = new URL(r.url)
    const local = url.protocol === 'file:' || url.protocol === 'devtools:' || url.protocol === 'data:'
    const dev = devUrl !== undefined && url.host === new URL(devUrl).host
    done({ cancel: !local && !dev })
  })

  const config = new Config(join(app.getPath('userData'), 'config.json'), join(testDir ?? app.getPath('documents'), 'Boveda', 'boveda.vault'))
  const locale = () => resolveLocale(config.value.language, app.getPreferredSystemLanguages()[0] ?? app.getLocale())
  const t: Translate = (key, params) => translate(locale(), key, params)
  const send = (e: AppEvent) => { if (win && !win.isDestroyed()) win.webContents.send('event', e) }
  const service = new VaultService({
    vaultPath: config.value.vaultPath,
    cloudFolder: config.value.cloudFolder,
    format: { derive: deriveInWorker, ...testFormat },
    deriveBytes: deriveInWorker,
    t,
    onEvent: (e) => {
      if (e === 'locked') { autoLock.stop(); void clipboard.clear().catch(() => {}) }
      send(e)
    },
  })
  const clipboard = new SecretClipboard(
    () => (win && !win.isDestroyed() ? win.getNativeWindowHandle().readBigInt64LE() : 0n),
    () => config.value.clipboardSeconds,
  )
  const autoLock = new AutoLock(() => config.value.autoLockMinutes, () => service.lock())
  powerMonitor.on('lock-screen', () => service.lock())
  powerMonitor.on('suspend', () => service.lock())

  registerIpc({ window: () => win!, pageUrl, service, config, clipboard, autoLock, locale, t })

  win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 860, minHeight: 560, show: false, title: 'Bóveda', backgroundColor: '#341539',
    webPreferences: {
      preload: join(here, '../preload/index.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false,
      spellcheck: false, devTools: !app.isPackaged,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  win.once('ready-to-show', () => win?.show())
  void win.loadURL(pageUrl)

  // Al cerrar: terminar de guardar, borrar el portapapeles y soltar la llave.
  let closing = false
  win.on('close', (e) => {
    if (closing) return
    e.preventDefault()
    closing = true
    void service.idle()
      .then(() => clipboard.clear())
      .catch(() => {})
      .finally(() => { service.lock(); win?.destroy(); app.quit() })
  })
}
