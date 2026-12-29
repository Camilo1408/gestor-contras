import { readFile, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { type BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import { ZodError, z } from 'zod'
import { VaultError } from '../core/errors'
import { generate, generatorSchema } from '../core/generator'
import { contentSchema, projectContentSchema } from '../core/model'
import type { Api, Reply } from '../shared/api'
import { type Locale, type Translate, isKey } from '../shared/i18n'
import type { AutoLock } from './autolock'
import type { SecretClipboard } from './clipboard'
import { type Config, preferencesSchema } from './config'
import type { VaultService } from './vault-service'

interface Deps {
  window: () => BrowserWindow
  /** URL exacta de la interfaz: solo ella puede llamar a la API. */
  pageUrl: string
  service: VaultService
  config: Config
  clipboard: SecretClipboard
  autoLock: AutoLock
  locale: () => Locale
  t: Translate
}

type Handlers = { [K in keyof Api]: { args: z.ZodType<Parameters<Api[K]>>; run: Api[K] } }
/** Conserva la relación entre el esquema de argumentos y la función. */
const on = <A extends unknown[], R>(args: z.ZodType<A>, run: (...a: A) => Promise<R>) => ({ args, run })

const id = z.uuid()
const password = z.string().min(1).max(1024)
const none = z.tuple([])
const secretRef = z.object({
  id, field: z.enum(['password', 'value', 'body', 'code']),
  index: z.number().int().nonnegative().optional(), version: z.number().int().nonnegative().optional(),
})
const MAX_CSV = 20 * 1024 * 1024

export function safeUrl(raw: string): string {
  const text = raw.trim()
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/:]+:\d+(\/|$)/.test(text) ? text : `https://${text}`
  let url: URL
  try { url = new URL(withScheme) } catch { throw new VaultError('invalid', 'La dirección no es válida.') }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new VaultError('invalid', 'Solo se pueden abrir direcciones http y https.')
  }
  return url.href
}

export function registerIpc({ window, pageUrl, service, config, clipboard, autoLock, locale, t }: Deps) {
  let picked: string | null = null
  const opened = async <T>(work: Promise<T>) => { const r = await work; autoLock.touch(); return r }
  const pick = async (o: Electron.OpenDialogOptions) => {
    const r = await dialog.showOpenDialog(window(), o)
    return r.canceled ? null : r.filePaths[0] ?? null
  }
  const pickFolder = (title: string) => pick({ title, properties: ['openDirectory', 'createDirectory'] })

  const handlers: Handlers = {
    status: on(none, () => service.status()),
    create: on(z.tuple([password]), (p) => opened(service.create(p))),
    unlock: on(z.tuple([password]), (p) => opened(service.unlock(p))),
    recover: on(z.tuple([z.string().max(200), password]), (k, p) => opened(service.recover(k, p))),
    pickVault: on(none, async () => {
      picked = await pick({ title: t('Elige el archivo de la bóveda'), properties: ['openFile'], filters: [{ name: 'Bóveda', extensions: ['vault'] }] })
      return picked
    }),
    adopt: on(z.tuple([password]), async (p) => {
      if (!picked) throw new VaultError('invalid', 'Elige primero un archivo.')
      await opened(service.adopt(picked, p))
      picked = null
    }),
    lock: on(none, async () => service.lock()),
    changePassword: on(z.tuple([password, password]), (a, b) => service.changePassword(a, b)),
    snapshot: on(none, async () => service.snapshot()),
    detail: on(z.tuple([id]), async (i) => service.detail(i)),
    editable: on(z.tuple([id]), async (i) => service.editable(i)),
    reveal: on(z.tuple([secretRef]), async (r) => service.secret(r)),
    copySecret: on(z.tuple([secretRef]), async (r) => clipboard.copy(service.secret(r))),
    copyText: on(z.tuple([z.string().max(10_000)]), (t) => clipboard.copy(t)),
    totp: on(z.tuple([id]), async (i) => service.totp(i)),
    copyTotp: on(z.tuple([id]), async (i) => clipboard.copy(service.totp(i).code)),
    saveItem: on(z.tuple([id.nullable(), contentSchema]), (i, c) => service.saveItem(i, c)),
    deleteItem: on(z.tuple([id]), (i) => service.deleteItem(i)),
    restoreVersion: on(z.tuple([id, z.number().int().nonnegative()]), (i, v) => service.restoreVersion(i, v)),
    setCodeUsed: on(z.tuple([id, z.number().int().nonnegative(), z.boolean()]), (i, n, u) => service.setCodeUsed(i, n, u)),
    saveProject: on(z.tuple([id.nullable(), projectContentSchema]), (i, c) => service.saveProject(i, c)),
    deleteProject: on(z.tuple([id]), (i) => service.deleteProject(i)),
    generate: on(z.tuple([generatorSchema]), async (o) => generate(o)),
    audit: on(none, async () => service.audit()),
    importPick: on(none, async () => {
      const file = await pick({ title: t('Elige el archivo CSV'), properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv'] }] })
      if (!file) return null
      if ((await stat(file)).size > MAX_CSV) throw new VaultError('invalid', 'El archivo es demasiado grande.')
      return service.prepareImport(basename(file), await readFile(file, 'utf8'))
    }),
    importConfirm: on(z.tuple([z.array(z.number().int().nonnegative()).max(100_000), id.nullable()]), (r, p) => service.confirmImport(r, p)),
    importCancel: on(none, async () => service.cancelImport()),
    exportKdbx: on(z.tuple([password]), async (p) => {
      const r = await dialog.showSaveDialog(window(), {
        title: t('Guardar para KeePassXC'), defaultPath: join(app.getPath('documents'), 'boveda-keepassxc.kdbx'),
        filters: [{ name: 'KeePassXC', extensions: ['kdbx'] }],
      })
      if (r.canceled || !r.filePath) return null
      const path = /\.kdbx$/i.test(r.filePath) ? r.filePath : `${r.filePath}.kdbx`
      const count = await service.exportKdbx(path, p)
      shell.showItemInFolder(path)
      return { path, count }
    }),
    settings: on(none, async () => ({ ...config.value, locale: locale() })),
    saveSettings: on(z.tuple([preferencesSchema.partial()]), async (s) => { await config.update(s); if (service.isOpen) autoLock.touch() }),
    pickCloudFolder: on(none, async () => {
      const folder = await pickFolder(t('Elige una carpeta de Google Drive, OneDrive o Dropbox'))
      if (folder) { await service.setCloudFolder(folder); await config.update({ cloudFolder: folder }) }
      return folder
    }),
    disableCloud: on(none, async () => { await service.setCloudFolder(null); await config.update({ cloudFolder: null }) }),
    moveVault: on(none, async () => {
      const folder = await pickFolder(t('Elige dónde guardar la bóveda'))
      return folder ? service.moveTo(folder, (vaultPath) => config.update({ vaultPath })) : null
    }),
    sync: on(z.union([z.tuple([]), z.tuple([password.optional()])]), (p?: string) => service.sync(p)),
    mergeCopies: on(none, () => service.mergeCopies()),
    openUrl: on(z.tuple([z.string().max(10_000)]), async (u) => shell.openExternal(safeUrl(u))),
    showVault: on(none, async () => shell.showItemInFolder(service.vaultPath)),
    activity: on(none, async () => { if (service.isOpen) autoLock.touch() }),
  }

  ipcMain.handle('api', async (event, method: unknown, args: unknown): Promise<Reply> => {
    const frame = event.senderFrame
    if (!frame || frame !== event.sender.mainFrame || frame.url.split('#')[0] !== pageUrl) {
      return { ok: false, code: 'invalid', message: t('Origen no permitido.') }
    }
    try {
      if (typeof method !== 'string' || !Object.hasOwn(handlers, method)) throw new VaultError('invalid', 'Operación desconocida.')
      const h = handlers[method as keyof Api] as unknown as { args: z.ZodType<unknown[]>; run: (...a: unknown[]) => Promise<unknown> }
      return { ok: true, value: await h.run(...h.args.parse(args)) }
    } catch (e) {
      if (e instanceof VaultError) return { ok: false, code: e.code, message: t(e.key, e.params) }
      // Solo se muestran los mensajes propios; los de zod son técnicos.
      if (e instanceof ZodError) {
        const own = e.issues[0]?.message ?? ''
        return { ok: false, code: 'invalid', message: t(isKey(own) ? own : 'Revisa los datos: hay un campo que no es válido.') }
      }
      const code = (e as NodeJS.ErrnoException).code
      return { ok: false, code: 'unknown', message: code ? t('No se pudo completar la operación ({code}).', { code }) : t('No se pudo completar la operación.') }
    }
  })
}
