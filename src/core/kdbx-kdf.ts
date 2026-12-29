import { argon2id } from '@noble/hashes/argon2.js'
import { type KdfParams, KEY_BYTES } from './crypto'

/** Argon2id para KDBX, que usa una sal de 32 bytes; libsodium solo admite 16. */
export const deriveForKdbx = (key: Uint8Array, salt: Uint8Array, kdf: KdfParams): Uint8Array =>
  argon2id(key, salt, { m: kdf.memBytes / 1024, t: kdf.ops, p: 1, dkLen: KEY_BYTES, maxmem: 2 ** 31 })
