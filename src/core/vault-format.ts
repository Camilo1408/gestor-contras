import { z } from 'zod'
import {
  type KdfLimits, type KdfParams, DEFAULT_KDF, DEFAULT_LIMITS, KEY_BYTES, SALT_BYTES, checksum,
  deriveFromPassword, deriveFromRecovery, fromB64, open, randomBytes, ready, seal, toB64, utf8, wipe,
} from './crypto'
import { VaultError } from './errors'
import { type VaultData, canonical, vaultSchema } from './model'

const box = z.object({ n: z.base64(), c: z.base64() })
const fileSchema = z.object({
  format: z.literal('boveda'),
  version: z.literal(1),
  vaultId: z.uuid(),
  keyId: z.uuid(),
  keyCreatedAt: z.number().int().nonnegative(),
  kdf: z.object({ alg: z.literal('argon2id13'), memBytes: z.number().int(), ops: z.number().int() }),
  salt: z.base64(),
  passwordBox: box,
  recoveryBox: box,
  body: box,
})
type VaultFile = z.infer<typeof fileSchema>
export type VaultHeader = Omit<VaultFile, 'body'>
type Identity = Omit<VaultHeader, 'passwordBox' | 'recoveryBox'>

/** Bóveda abierta. `key` cifra el contenido y no debe salir del proceso principal. */
export interface Session { header: VaultHeader; key: Uint8Array }
export type Derive = (password: string, salt: Uint8Array, kdf: KdfParams) => Promise<Uint8Array>
export interface FormatOptions { kdf?: KdfParams; limits?: KdfLimits; derive?: Derive }

const deriveHere: Derive = async (p, s, k) => deriveFromPassword(p, s, k)
const damaged = () => new VaultError('damaged', 'El archivo de la bóveda está dañado o incompleto.')

const wrapAad = (kind: 'password' | 'recovery', h: Identity) => {
  const { format, version, vaultId, keyId, keyCreatedAt, kdf, salt } = h
  return utf8(canonical({ kind, format, version, vaultId, keyId, keyCreatedAt, kdf, salt }))
}
const bodyAad = (h: VaultHeader) => utf8(canonical({ kind: 'body', ...h }))

// ---- Clave de recuperación: 32 bytes + 2 de comprobación en base32 de Crockford ----
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function formatRecoveryKey(secret: Uint8Array): string {
  let bits = 0, value = 0, out = ''
  for (const b of [...secret, ...checksum(secret, 2)]) {
    value = (value << 8) | b
    bits += 8
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5 }
    value &= (1 << bits) - 1
  }
  if (bits) out += ALPHABET[(value << (5 - bits)) & 31]
  return out.match(/.{1,5}/g)!.join('-')
}

export function parseRecoveryKey(input: string): Uint8Array {
  const bad = () => new VaultError('bad-recovery-key', 'La clave de recuperación no es correcta. Revisa que esté completa.')
  const clean = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  let bits = 0, value = 0
  const bytes: number[] = []
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch)
    if (v < 0) throw bad()
    value = (value << 5) | v
    bits += 5
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8 }
    value &= (1 << bits) - 1
  }
  if (clean.length !== 55 || bytes.length !== KEY_BYTES + 2 || value !== 0) throw bad()
  const secret = new Uint8Array(bytes.slice(0, KEY_BYTES))
  const sum = checksum(secret, 2)
  if (sum[0] !== bytes[KEY_BYTES] || sum[1] !== bytes[KEY_BYTES + 1]) throw bad()
  return secret
}

// ---- Llaves ----
async function newKeys(vaultId: string, keyCreatedAt: number, password: string, opts: FormatOptions) {
  const kdf = opts.kdf ?? DEFAULT_KDF
  const salt = randomBytes(SALT_BYTES)
  const identity: Identity = {
    format: 'boveda', version: 1, vaultId, keyId: crypto.randomUUID(), keyCreatedAt, kdf, salt: toB64(salt),
  }
  const key = randomBytes(KEY_BYTES)
  const secret = randomBytes(KEY_BYTES)
  const fromPassword = await (opts.derive ?? deriveHere)(password, salt, kdf)
  const fromRecovery = deriveFromRecovery(secret)
  const header: VaultHeader = {
    ...identity,
    passwordBox: seal(key, fromPassword, wrapAad('password', identity)),
    recoveryBox: seal(key, fromRecovery, wrapAad('recovery', identity)),
  }
  const recoveryKey = formatRecoveryKey(secret)
  for (const b of [secret, fromPassword, fromRecovery]) wipe(b)
  return { session: { header, key } satisfies Session, recoveryKey }
}

export async function createVault(password: string, data: VaultData, opts: FormatOptions = {}) {
  await ready()
  const keys = await newKeys(crypto.randomUUID(), Date.now(), password, opts)
  return { ...keys, text: encodeVault(keys.session, data) }
}

/** Llave, contraseña y clave de recuperación nuevas para la misma bóveda. */
export async function rotateKeys(session: Session, password: string, opts: FormatOptions = {}) {
  await ready()
  const when = Math.max(Date.now(), session.header.keyCreatedAt + 1)
  return newKeys(session.header.vaultId, when, password, opts)
}

// ---- Lectura y escritura ----
export function parseVaultFile(text: string): VaultFile {
  try {
    return fileSchema.parse(JSON.parse(text))
  } catch {
    throw damaged()
  }
}

export function encodeVault(session: Session, data: VaultData): string {
  // Última barrera: una llave borrada de memoria dejaría el archivo legible para cualquiera.
  if (session.key.every((b) => b === 0)) throw new VaultError('locked', 'La bóveda está bloqueada.')
  const plain = utf8(JSON.stringify(vaultSchema.parse(data)))
  const body = seal(plain, session.key, bodyAad(session.header))
  wipe(plain)
  return JSON.stringify({ ...session.header, body })
}

function decode(file: VaultFile, session: Session): VaultData {
  const plain = open(file.body, session.key, bodyAad(session.header))
  try {
    return vaultSchema.parse(JSON.parse(Buffer.from(plain).toString('utf8')))
  } catch {
    throw damaged()
  } finally {
    wipe(plain)
  }
}

export function decodeWithSession(text: string, session: Session): VaultData {
  const file = parseVaultFile(text)
  const { body: _b, ...header } = file
  if (canonical(header) !== canonical(session.header)) throw damaged()
  return decode(file, session)
}

export async function openWithPassword(text: string, password: string, opts: FormatOptions = {}) {
  await ready()
  const file = parseVaultFile(text)
  const { body: _b, ...header } = file
  const { minMem, maxMem, minOps, maxOps } = opts.limits ?? DEFAULT_LIMITS
  const { memBytes, ops } = file.kdf
  const salt = fromB64(file.salt)
  if (memBytes < minMem || memBytes > maxMem || ops < minOps || ops > maxOps || salt.length !== SALT_BYTES) throw damaged()
  const kek = await (opts.derive ?? deriveHere)(password, salt, file.kdf)
  let key: Uint8Array
  try {
    key = open(file.passwordBox, kek, wrapAad('password', header))
  } catch {
    throw new VaultError('wrong-password', 'La contraseña maestra no es correcta.')
  } finally {
    wipe(kek)
  }
  const session: Session = { header, key }
  return { session, data: decode(file, session) }
}

export async function openWithRecovery(text: string, recoveryKey: string) {
  await ready()
  const file = parseVaultFile(text)
  const { body: _b, ...header } = file
  const secret = parseRecoveryKey(recoveryKey)
  const kek = deriveFromRecovery(secret)
  let key: Uint8Array
  try {
    key = open(file.recoveryBox, kek, wrapAad('recovery', header))
  } catch {
    throw new VaultError('bad-recovery-key', 'Esa clave de recuperación no corresponde a esta bóveda.')
  } finally {
    wipe(secret)
    wipe(kek)
  }
  const session: Session = { header, key }
  return { session, data: decode(file, session) }
}
