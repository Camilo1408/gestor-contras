import { existsSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { audit, isWeak } from '../core/audit'
import { wipe } from '../core/crypto'
import { type ImportRow, hostOf, parseCsv } from '../core/csv-import'
import { VaultError } from '../core/errors'
import { mergeVaults } from '../core/merge'
import {
  type Item, type ItemContent, type VaultData, canonical, contentOf, contentSchema, emptyVault, mergeHistory,
} from '../core/model'
import { totpCode, validateTotp } from '../core/totp'
import {
  type FormatOptions, type Session, createVault, encodeVault, openWithPassword, openWithRecovery, rotateKeys,
} from '../core/vault-format'
import { type DeriveBytes, toKdbx } from '../core/kdbx-export'
import { type Translate, translator } from '../shared/i18n'
import type { AppEvent, Detail, ImportPreview, ListEntry, SecretRef, Snapshot, Status, SyncStatus } from '../shared/api'
import { atomicWriteBytes, backup, readIfExists } from './storage'
import { type Opened, VAULT_NAME, archiveCopy, conflictCopies, readCopy, syncWith, writeVault } from './sync'

export const MIN_PASSWORD = 14
const KEEP_COPIES = 10

export interface ServiceOptions {
  vaultPath: string
  cloudFolder: string | null
  format?: FormatOptions
  /** Argon2id para el archivo de KeePassXC. */
  deriveBytes?: DeriveBytes
  /** Solo para pruebas; por defecto, KDBX_KDF. */
  exportKdf?: FormatOptions['kdf']
  onEvent?: (e: AppEvent) => void
  /** Textos que quedan dentro de los datos: títulos importados y campos exportados. */
  t?: Translate
}

const locked = () => new VaultError('locked', 'La bóveda está bloqueada.')
const notFound = () => new VaultError('not-found', 'Ese elemento ya no existe.')

function checkNewPassword(password: string) {
  if (password.length < MIN_PASSWORD) {
    throw new VaultError('weak-password', 'Usa al menos {n} caracteres.', { n: MIN_PASSWORD })
  }
  if (isWeak(password)) throw new VaultError('weak-password', 'Esa contraseña es fácil de adivinar. Prueba con una frase más larga.')
}

function mainSecret(c: ItemContent): string {
  if (c.type === 'login') return c.password
  if (c.type === 'apikey') return c.value
  if (c.type === 'note') return c.body
  return ''
}

function redact(c: ItemContent): ItemContent {
  if (c.type === 'login') return { ...c, password: '', totp: '' }
  if (c.type === 'apikey') return { ...c, value: '' }
  if (c.type === 'note') return { ...c, body: '' }
  if (c.type === 'recovery') return { ...c, codes: [] }
  return c
}

function entryOf(i: Item): ListEntry {
  const base = {
    id: i.id, type: i.type, title: i.title, projectId: i.projectId, tags: i.tags, favorite: i.favorite, updatedAt: i.updatedAt,
  }
  switch (i.type) {
    case 'login': return { ...base, subtitle: i.username || hostOf(i.url) }
    case 'apikey': return { ...base, subtitle: [i.service, i.variable].filter(Boolean).join(' · '), environment: i.environment, expiresAt: i.expiresAt }
    case 'link': return { ...base, subtitle: hostOf(i.url) || i.url }
    case 'recovery': return { ...base, subtitle: i.service, codesLeft: i.codes.filter((c) => !c.used).length }
    case 'note': return { ...base, subtitle: '' }
  }
}

export class VaultService {
  private state: Opened | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private pendingImport: ImportRow[] | null = null
  private sync_: SyncStatus
  private lastCloudText: string | null = null

  constructor(private readonly o: ServiceOptions) {
    this.sync_ = { state: o.cloudFolder ? 'unavailable' : 'off', at: null, conflictCopies: 0 }
  }

  get vaultPath() { return this.o.vaultPath }
  get isOpen() { return this.state !== null }
  private get t() { return this.o.t ?? translator('es') }
  private get format() { return this.o.format ?? {} }
  private emit(e: AppEvent) { this.o.onEvent?.(e) }

  /** Las operaciones que escriben van de una en una. */
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.queue.then(fn)
    this.queue = result.catch(() => {})
    return result
  }

  /** Espera a que terminen las escrituras pendientes. */
  idle() { return this.queue.then(() => {}) }

  private open_(): Opened {
    if (!this.state) throw locked()
    return this.state
  }

  private item(id: string): Item {
    const found = this.open_().data.items.find((i) => i.id === id)
    if (!found) throw notFound()
    return found
  }

  async status(): Promise<Status> {
    const phase = this.state ? 'open' : (await readIfExists(this.o.vaultPath)) === null ? 'none' : 'locked'
    return { phase, sync: this.sync_ }
  }

  // ---- Abrir y cerrar ----
  create(password: string) {
    return this.run(async () => {
      checkNewPassword(password)
      if ((await readIfExists(this.o.vaultPath)) !== null) throw new VaultError('exists', 'Ya existe una bóveda en esa ubicación.')
      const data = emptyVault()
      const v = await createVault(password, data, this.format)
      await writeVault(this.o.vaultPath, v.session, v.text)
      this.state = { session: v.session, data }
      this.syncSoon()
      return { recoveryKey: v.recoveryKey }
    })
  }

  private async localText() {
    const text = await readIfExists(this.o.vaultPath)
    if (text === null) throw new VaultError('not-found', 'No se encuentra el archivo de la bóveda.')
    return text
  }

  unlock(password: string) {
    return this.run(async () => {
      this.state = await openWithPassword(await this.localText(), password, this.format)
      this.syncSoon()
    })
  }

  recover(recoveryKey: string, next: string) {
    return this.run(async () => {
      checkNewPassword(next)
      const opened = await openWithRecovery(await this.localText(), recoveryKey)
      this.state = opened
      try {
        return await this.rotate(next)
      } catch (e) {
        if (this.state === opened) this.state = null
        throw e
      }
    })
  }

  /** Usa otro archivo de bóveda (otro equipo o una copia). La actual pasa a `copias/`. */
  adopt(path: string, password: string) {
    return this.run(async () => {
      const text = await readFile(path, 'utf8')
      const opened = await openWithPassword(text, password, this.format)
      await backup(this.o.vaultPath, KEEP_COPIES)
      await writeVault(this.o.vaultPath, opened.session, text)
      this.state = opened
      this.syncSoon()
    })
  }

  lock() {
    const old = this.state
    this.state = null
    this.pendingImport = null
    this.lastCloudText = null
    if (!old) return
    // Una escritura en curso aún usa la llave: se borra cuando la cola termina.
    void this.queue.then(() => wipe(old.session.key))
    this.emit('locked')
  }

  // ---- Guardar ----
  private async commit(from: Opened, next: Opened) {
    const text = encodeVault(next.session, next.data)
    await backup(this.o.vaultPath, KEEP_COPIES)
    await writeVault(this.o.vaultPath, next.session, text)
    // Si se bloqueó mientras se guardaba, no se vuelve a abrir.
    if (this.state === from) this.state = next
    else if (next.session !== from.session) {
      // La operación en curso aún puede necesitar la llave nueva: se borra al terminar.
      void this.queue.then(() => wipe(next.session.key))
    }
  }

  private edit<T>(change: (data: VaultData, now: number) => T): Promise<T> {
    return this.run(async () => {
      const from = this.open_()
      const data = structuredClone(from.data)
      const result = change(data, Date.now())
      await this.commit(from, { session: from.session, data })
      this.syncSoon()
      return result
    })
  }

  private async rotate(password: string) {
    await this.syncNow()
    const from = this.open_()
    const cloudBefore = this.sync_.state === 'ok' ? this.lastCloudText : null
    const { session, recoveryKey } = await rotateKeys(from.session, password, this.format)
    const next = { session, data: from.data }
    await this.commit(from, next)
    if (this.o.cloudFolder && cloudBefore !== null && this.state === next) {
      try {
        const path = join(this.o.cloudFolder, VAULT_NAME)
        if ((await readIfExists(path)) === cloudBefore) {
          const text = encodeVault(session, next.data)
          await writeVault(path, session, text)
          this.lastCloudText = text
        }
      } catch {
        // La bóveda local ya cambió; la nube quedará pendiente y pedirá la contraseña anterior.
        this.setSync('error')
      }
    }
    return { recoveryKey }
  }

  changePassword(current: string, next: string) {
    return this.run(async () => {
      this.open_()
      checkNewPassword(next)
      const check = await openWithPassword(await this.localText(), current, this.format)
      wipe(check.session.key)
      return this.rotate(next)
    })
  }

  // ---- Consultar ----
  snapshot(): Snapshot {
    const { items, projects } = this.open_().data
    const known = new Set(projects.map((p) => p.id))
    return {
      items: items.map(entryOf).map((e) => (e.projectId && !known.has(e.projectId) ? { ...e, projectId: null } : e)),
      projects,
    }
  }

  detail(id: string): Detail {
    const i = this.item(id)
    const known = this.open_().data.projects.some((p) => p.id === i.projectId)
    const content = redact(contentOf(i))
    return {
      id, createdAt: i.createdAt, updatedAt: i.updatedAt,
      content: { ...content, projectId: known ? content.projectId : null },
      hasSecret: mainSecret(contentOf(i)) !== '',
      hasTotp: i.type === 'login' && i.totp !== '',
      codes: i.type === 'recovery' ? i.codes.map((c) => ({ used: c.used })) : [],
      history: i.history.map((h) => ({ savedAt: h.savedAt, title: h.content.title, hasSecret: mainSecret(h.content) !== '' })),
    }
  }

  editable(id: string): ItemContent {
    return contentOf(this.item(id))
  }

  secret({ id, field, index, version }: SecretRef): string {
    const item = this.item(id)
    const c = version === undefined ? contentOf(item) : item.history[version]?.content
    if (!c) throw notFound()
    const value =
      field === 'password' && c.type === 'login' ? c.password
      : field === 'value' && c.type === 'apikey' ? c.value
      : field === 'body' && c.type === 'note' ? c.body
      : field === 'code' && c.type === 'recovery' ? c.codes[index ?? -1]?.code
      : undefined
    if (value === undefined) throw notFound()
    return value
  }

  totp(id: string) {
    const i = this.item(id)
    if (i.type !== 'login' || !i.totp) throw notFound()
    return totpCode(i.totp)
  }

  audit() { return audit(this.open_().data.items) }

  // ---- Modificar ----
  async saveItem(id: string | null, input: ItemContent): Promise<string> {
    const content = contentSchema.parse(input)
    if (content.type === 'login' && content.totp.trim()) validateTotp(content.totp)
    return this.edit((data, now) => {
      if (id === null) {
        const newId = crypto.randomUUID()
        data.items.push({ ...content, id: newId, createdAt: now, updatedAt: now, history: [] })
        return newId
      }
      this.replace(data, id, content, now)
      return id
    })
  }

  private replace(data: VaultData, id: string, content: ItemContent, now: number) {
    const at = data.items.findIndex((i) => i.id === id)
    const old = data.items[at]
    if (!old) throw notFound()
    const before = contentOf(old)
    const same = canonical({ ...before, favorite: false }) === canonical({ ...content, favorite: false })
    data.items[at] = {
      ...content, id, createdAt: old.createdAt,
      // Nunca retrocede, aunque el reloj del equipo lo haga.
      updatedAt: Math.max(now, old.updatedAt + 1),
      history: same ? old.history : mergeHistory([{ savedAt: old.updatedAt, content: before }], old.history),
    }
  }

  restoreVersion(id: string, version: number) {
    return this.edit((data, now) => {
      const content = data.items.find((i) => i.id === id)?.history[version]?.content
      if (!content) throw notFound()
      this.replace(data, id, content, now)
    })
  }

  setCodeUsed(id: string, index: number, used: boolean) {
    return this.edit((data, now) => {
      const item = data.items.find((i) => i.id === id)
      if (item?.type !== 'recovery' || !item.codes[index]) throw notFound()
      item.codes[index].used = used
      item.updatedAt = Math.max(now, item.updatedAt + 1)
    })
  }

  deleteItem(id: string) {
    return this.edit((data, now) => {
      const item = data.items.find((i) => i.id === id)
      if (!item) throw notFound()
      data.items = data.items.filter((i) => i.id !== id)
      data.tombstones.push({ id, deletedAt: Math.max(now, item.updatedAt) })
    })
  }

  saveProject(id: string | null, content: { name: string; description: string }): Promise<string> {
    return this.edit((data, now) => {
      if (id === null) {
        const newId = crypto.randomUUID()
        data.projects.push({ ...content, id: newId, createdAt: now, updatedAt: now })
        return newId
      }
      const p = data.projects.find((x) => x.id === id)
      if (!p) throw notFound()
      Object.assign(p, content, { updatedAt: Math.max(now, p.updatedAt + 1) })
      return id
    })
  }

  /** Los elementos del proyecto se conservan, sin proyecto. */
  deleteProject(id: string) {
    return this.edit((data, now) => {
      const p = data.projects.find((x) => x.id === id)
      if (!p) throw notFound()
      data.projects = data.projects.filter((x) => x.id !== id)
      data.tombstones.push({ id, deletedAt: Math.max(now, p.updatedAt) })
    })
  }

  // ---- Importar ----
  prepareImport(file: string, text: string): ImportPreview {
    const { rows, skipped } = parseCsv(text, this.open_().data.items, this.t('Sin título'))
    this.pendingImport = rows
    return {
      file, skipped,
      rows: rows.map(({ login: l, duplicate }) => ({ title: l.title, username: l.username, url: l.url, duplicate })),
    }
  }

  cancelImport() { this.pendingImport = null }

  async confirmImport(indexes: number[], projectId: string | null): Promise<number> {
    const rows = this.pendingImport
    if (!rows) throw new VaultError('invalid', 'Vuelve a elegir el archivo.')
    const chosen = [...new Set(indexes)].map((i) => rows[i]).filter((r) => r !== undefined)
    if (!chosen.length) return 0
    // Se valida todo antes de guardar: o entra completo o no entra nada.
    const contents = chosen.map((r) => contentSchema.parse({ ...r.login, projectId }))
    await this.edit((data, now) => {
      for (const c of contents) data.items.push({ ...c, id: crypto.randomUUID(), createdAt: now, updatedAt: now, history: [] })
    })
    this.pendingImport = null
    return contents.length
  }

  // ---- Exportar ----
  /** Base de KeePassXC cifrada con la misma contraseña maestra. No reemplaza archivos existentes. */
  exportKdbx(path: string, password: string): Promise<number> {
    return this.run(async () => {
      const { data } = this.open_()
      const check = await openWithPassword(await this.localText(), password, this.format)
      wipe(check.session.key)
      if (existsSync(path)) {
        throw new VaultError('exists', 'Ya existe un archivo con ese nombre. Elige otro para no sobrescribir una base de KeePassXC.')
      }
      const bytes = await toKdbx(data, password, { kdf: this.o.exportKdf, derive: this.o.deriveBytes, t: this.t })
      await atomicWriteBytes(path, bytes, (written) => {
        if (!written.equals(bytes)) throw new VaultError('io', 'El archivo no se escribió bien. Inténtalo de nuevo.')
      })
      return data.items.length
    })
  }

  // ---- Nube y ubicación ----
  private setSync(state: SyncStatus['state'], copies = this.sync_.conflictCopies) {
    this.sync_ = { state, at: state === 'ok' ? Date.now() : this.sync_.at, conflictCopies: copies }
    this.emit('sync')
  }

  private syncSoon() {
    if (!this.o.cloudFolder) return
    void this.run(() => this.syncNow()).catch(() => {})
  }

  private async syncNow(cloudPassword?: string): Promise<void> {
    const from = this.state
    if (!from) return
    if (!this.o.cloudFolder) return this.setSync('off', 0)
    let changed = false
    let at: Opened = from
    try {
      const r = await syncWith(this.o.cloudFolder, from, async (next) => {
        await this.commit(at, next)
        at = next
        changed = true
      }, cloudPassword, this.format)
      this.lastCloudText = this.state ? r.cloudText ?? null : null
      const copies = await conflictCopies(this.o.cloudFolder, from.session.header.vaultId)
      this.setSync(r.state, copies.length)
    } catch (e) {
      if (e instanceof VaultError && e.code === 'wrong-password') {
        this.setSync('needs-password')
        throw e
      }
      this.setSync('error')
    }
    if (changed && this.state) this.emit('changed')
  }

  sync(cloudPassword?: string): Promise<SyncStatus> {
    return this.run(async () => {
      this.open_()
      await this.syncNow(cloudPassword)
      return this.sync_
    })
  }

  mergeCopies() {
    return this.run(async () => {
      const from = this.open_()
      const folder = this.o.cloudFolder
      if (!folder) return { merged: 0, skipped: 0 }
      const copies = await conflictCopies(folder, from.session.header.vaultId)
      const read = copies.map((c) => ({ c, data: readCopy(c.text, from.session) }))
      const usable = read.flatMap((r) => (r.data ? [{ c: r.c, data: r.data }] : []))
      if (usable.length) {
        const data = usable.reduce((acc, r) => mergeVaults(acc, r.data), from.data)
        await this.commit(from, { session: from.session, data })
        for (const { c } of usable) await archiveCopy(folder, c)
        await this.syncNow()
        this.emit('changed')
      }
      return { merged: usable.length, skipped: copies.length - usable.length }
    })
  }

  setCloudFolder(folder: string | null): Promise<void> {
    return this.run(async () => {
      if (folder && resolve(folder).toLowerCase() === resolve(dirname(this.o.vaultPath)).toLowerCase()) {
        throw new VaultError('invalid', 'Elige una carpeta distinta de la que ya contiene la bóveda.')
      }
      this.o.cloudFolder = folder
      this.sync_ = { state: folder ? 'unavailable' : 'off', at: null, conflictCopies: 0 }
      await this.syncNow()
    })
  }

  /** Mueve la bóveda. El archivo anterior solo se retira tras verificar el nuevo y copiarlo a `copias/`. */
  moveTo(folder: string, beforeRemoving: (path: string) => Promise<void>): Promise<string> {
    return this.run(async () => {
      const { session, data } = this.open_()
      const path = join(folder, VAULT_NAME)
      if (this.o.cloudFolder && resolve(folder).toLowerCase() === resolve(this.o.cloudFolder).toLowerCase()) {
        throw new VaultError('invalid', 'Esa es la carpeta de la nube. Elige otra para la bóveda local.')
      }
      if ((await readIfExists(path)) !== null) throw new VaultError('exists', 'Ya hay una bóveda en esa carpeta.')
      await writeVault(path, session, encodeVault(session, data))
      const old = this.o.vaultPath
      await beforeRemoving(path)
      this.o.vaultPath = path
      await backup(old, KEEP_COPIES)
      await rm(old, { force: true })
      return path
    })
  }
}

export type { Session }
