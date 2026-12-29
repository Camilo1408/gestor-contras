import sodium from 'libsodium-wrappers-sumo'
import { VaultError } from './errors'

export interface KdfParams { alg: 'argon2id13'; memBytes: number; ops: number }
export interface KdfLimits { minMem: number; maxMem: number; minOps: number; maxOps: number }
export interface Box { n: string; c: string }

const MiB = 1024 * 1024
export const DEFAULT_KDF: KdfParams = { alg: 'argon2id13', memBytes: 256 * MiB, ops: 3 }
export const DEFAULT_LIMITS: KdfLimits = { minMem: 64 * MiB, maxMem: 1024 * MiB, minOps: 2, maxOps: 10 }

export const KEY_BYTES = 32
export const SALT_BYTES = 16
const NONCE_BYTES = 24
const TAG_BYTES = 16

export const ready = () => sodium.ready
export const toB64 = (b: Uint8Array) => Buffer.from(b).toString('base64')
export const fromB64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'))
export const utf8 = (s: string) => new Uint8Array(Buffer.from(s, 'utf8'))
export const randomBytes = (n: number) => sodium.randombytes_buf(n)
export const wipe = (b: Uint8Array) => { b.fill(0) }

export function deriveFromPassword(password: string, salt: Uint8Array, kdf: KdfParams): Uint8Array {
  const bytes = utf8(password.normalize('NFKC'))
  try {
    return sodium.crypto_pwhash(KEY_BYTES, bytes, salt, kdf.ops, kdf.memBytes, sodium.crypto_pwhash_ALG_ARGON2ID13)
  } finally {
    wipe(bytes)
  }
}

/** La clave de recuperación ya tiene 256 bits aleatorios: basta un hash con separación de dominio. */
export function deriveFromRecovery(secret: Uint8Array): Uint8Array {
  return sodium.crypto_generichash(KEY_BYTES, utf8('boveda/1/recovery'), secret)
}

export function checksum(data: Uint8Array, bytes: number): Uint8Array {
  return sodium.crypto_generichash(32, data, null).slice(0, bytes)
}

export function seal(plain: Uint8Array, key: Uint8Array, aad: Uint8Array): Box {
  const nonce = randomBytes(NONCE_BYTES)
  const c = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(plain, aad, null, nonce, key)
  return { n: toB64(nonce), c: toB64(c) }
}

export function open(box: Box, key: Uint8Array, aad: Uint8Array): Uint8Array {
  const nonce = fromB64(box.n)
  const cipher = fromB64(box.c)
  if (nonce.length !== NONCE_BYTES || cipher.length < TAG_BYTES) {
    throw new VaultError('damaged', 'El archivo de la bóveda está dañado.')
  }
  try {
    return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, cipher, aad, nonce, key)
  } catch {
    throw new VaultError('damaged', 'El archivo de la bóveda está dañado o fue modificado.')
  }
}
