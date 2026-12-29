import { mkdir, readdir, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { VaultError } from '../core/errors'
import { mergeVaults, sameVault } from '../core/merge'
import { type VaultData, canonical } from '../core/model'
import {
  type FormatOptions, type Session, decodeWithSession, encodeVault, openWithPassword, parseVaultFile,
} from '../core/vault-format'
import type { SyncState } from '../shared/api'
import { atomicWrite, readIfExists } from './storage'

export const VAULT_NAME = 'boveda.vault'
export interface Opened { session: Session; data: VaultData }

export interface SyncResult {
  state: SyncState
  /** Presente cuando la copia local debe actualizarse. */
  next?: Opened
  /** Texto que quedó en la nube. */
  cloudText?: string
}

const sameKey = (text: string, session: Session) => {
  const { body: _b, ...header } = parseVaultFile(text)
  return canonical(header) === canonical(session.header)
}

export const writeVault = (path: string, session: Session, text: string) =>
  atomicWrite(path, text, (written) => { decodeWithSession(written, session) })

async function isFolder(path: string) {
  return stat(path).then((s) => s.isDirectory(), () => false)
}

/**
 * Combina la bóveda local con la copia de la nube. Nunca reemplaza una copia que no
 * se haya podido leer. `saveLocal` se ejecuta antes de escribir en la nube.
 */
export async function syncWith(
  folder: string, local: Opened, saveLocal: (next: Opened) => Promise<void>,
  cloudPassword: string | undefined, opts: FormatOptions,
): Promise<SyncResult> {
  if (!(await isFolder(folder))) return { state: 'unavailable' }
  const path = join(folder, VAULT_NAME)
  let current = local
  for (let attempt = 0; attempt < 3; attempt++) {
    const text = await readIfExists(path)
    let remote: Opened | null = null
    if (text !== null) {
      try {
        if (parseVaultFile(text).vaultId !== current.session.header.vaultId) return { state: 'other-vault' }
        if (sameKey(text, current.session)) {
          remote = { session: current.session, data: decodeWithSession(text, current.session) }
        }
      } catch {
        return { state: 'damaged' }
      }
      if (!remote) {
        if (cloudPassword === undefined) return { state: 'needs-password' }
        remote = await openWithPassword(text, cloudPassword, opts)
      }
      const data = mergeVaults(current.data, remote.data)
      // Si la contraseña se cambió después en el otro equipo, se adopta la suya.
      const session = remote.session.header.keyCreatedAt > current.session.header.keyCreatedAt ? remote.session : current.session
      if (session !== current.session || !sameVault(data, current.data)) {
        current = { session, data }
        await saveLocal(current)
      }
      if (session === remote.session && sameVault(data, remote.data)) return { state: 'ok', next: current, cloudText: text }
    }
    // Otro equipo pudo escribir mientras tanto: en ese caso se vuelve a combinar.
    if ((await readIfExists(path)) !== text) continue
    const out = encodeVault(current.session, current.data)
    await writeVault(path, current.session, out)
    return { state: 'ok', next: current, cloudText: out }
  }
  return { state: 'error' }
}

/** Duplicados que crea el cliente de la nube, p. ej. "boveda (1).vault". */
export async function conflictCopies(folder: string, vaultId: string): Promise<{ path: string; name: string; text: string }[]> {
  if (!(await isFolder(folder))) return []
  const found = []
  for (const name of await readdir(folder)) {
    if (!name.toLowerCase().endsWith('.vault') || name.toLowerCase() === VAULT_NAME) continue
    const path = join(folder, name)
    try {
      const text = await readIfExists(path)
      if (text !== null && parseVaultFile(text).vaultId === vaultId) found.push({ path, name, text })
    } catch { /* no es una copia legible de esta bóveda */ }
  }
  return found
}

export function readCopy(text: string, session: Session): VaultData | null {
  try {
    return decodeWithSession(text, session)
  } catch (e) {
    if (e instanceof VaultError) return null
    throw e
  }
}

/** Aparta una copia ya combinada, sin borrarla. */
export async function archiveCopy(folder: string, copy: { path: string; name: string }) {
  const dir = join(folder, 'combinadas')
  await mkdir(dir, { recursive: true })
  await rename(copy.path, join(dir, `${Date.now()}-${copy.name}`))
}
