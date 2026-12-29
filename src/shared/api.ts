import type { Audit } from '../core/audit'
import type { ErrorCode } from '../core/errors'
import type { GeneratorOptions } from '../core/generator'
import type { Language, Locale } from './i18n'
import type { ItemContent, ItemType, Project } from '../core/model'

/** Metadatos para la lista. Nunca incluye secretos. */
export interface ListEntry {
  id: string; type: ItemType; title: string; subtitle: string; projectId: string | null
  tags: string[]; favorite: boolean; updatedAt: number
  environment?: string; expiresAt?: string; codesLeft?: number
}

export type SecretField = 'password' | 'value' | 'body' | 'code'
export interface SecretRef { id: string; field: SecretField; index?: number; version?: number }

export interface Detail {
  id: string; createdAt: number; updatedAt: number
  /** Contenido con los campos secretos vacíos. */
  content: ItemContent
  hasSecret: boolean; hasTotp: boolean
  codes: { used: boolean }[]
  history: { savedAt: number; title: string; hasSecret: boolean }[]
}

export type SyncState = 'off' | 'ok' | 'unavailable' | 'damaged' | 'other-vault' | 'needs-password' | 'error'
export interface SyncStatus { state: SyncState; at: number | null; conflictCopies: number }

export interface Status { phase: 'none' | 'locked' | 'open'; sync: SyncStatus }
export interface Snapshot { items: ListEntry[]; projects: Project[] }
export interface Settings {
  vaultPath: string; cloudFolder: string | null; autoLockMinutes: number; clipboardSeconds: number
  language: Language
}
export interface ImportPreview {
  file: string; skipped: number
  rows: { title: string; username: string; url: string; duplicate: boolean }[]
}

export interface Api {
  status(): Promise<Status>
  create(password: string): Promise<{ recoveryKey: string }>
  unlock(password: string): Promise<void>
  recover(recoveryKey: string, newPassword: string): Promise<{ recoveryKey: string }>
  /** Elige un archivo de bóveda. Devuelve su ruta, o null si se cancela. */
  pickVault(): Promise<string | null>
  /** Abre el archivo elegido y lo deja como bóveda de este equipo. */
  adopt(password: string): Promise<void>
  lock(): Promise<void>
  changePassword(current: string, next: string): Promise<{ recoveryKey: string }>
  snapshot(): Promise<Snapshot>
  detail(id: string): Promise<Detail>
  editable(id: string): Promise<ItemContent>
  reveal(ref: SecretRef): Promise<string>
  copySecret(ref: SecretRef): Promise<void>
  copyText(text: string): Promise<void>
  totp(id: string): Promise<{ code: string; expiresAt: number }>
  copyTotp(id: string): Promise<void>
  saveItem(id: string | null, content: ItemContent): Promise<string>
  deleteItem(id: string): Promise<void>
  restoreVersion(id: string, version: number): Promise<void>
  setCodeUsed(id: string, index: number, used: boolean): Promise<void>
  saveProject(id: string | null, content: { name: string; description: string }): Promise<string>
  deleteProject(id: string): Promise<void>
  generate(options: GeneratorOptions): Promise<string>
  audit(): Promise<Audit>
  importPick(): Promise<ImportPreview | null>
  importConfirm(rows: number[], projectId: string | null): Promise<number>
  importCancel(): Promise<void>
  /** Crea un .kdbx para KeePassXC. Devuelve null si se cancela. */
  exportKdbx(password: string): Promise<{ path: string; count: number } | null>
  /** `locale` es el idioma que resulta de `language` y del sistema. */
  settings(): Promise<Settings & { locale: Locale }>
  saveSettings(s: Partial<Pick<Settings, 'autoLockMinutes' | 'clipboardSeconds' | 'language'>>): Promise<void>
  pickCloudFolder(): Promise<string | null>
  disableCloud(): Promise<void>
  moveVault(): Promise<string | null>
  sync(cloudPassword?: string): Promise<SyncStatus>
  mergeCopies(): Promise<{ merged: number; skipped: number }>
  openUrl(url: string): Promise<void>
  showVault(): Promise<void>
  activity(): Promise<void>
}

export type Reply = { ok: true; value: unknown } | { ok: false; code: ErrorCode | 'unknown'; message: string }
export type AppEvent = 'locked' | 'sync' | 'changed'
