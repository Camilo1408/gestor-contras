// Lector independiente del formato: solo usa node:crypto y libsodium, sin el código de la app.
// Sirve como garantía de que los datos se pueden recuperar aunque la app deje de funcionar.
import { argon2Sync } from 'node:crypto'
import sodium from 'libsodium-wrappers-sumo'

const canonical = (v) => JSON.stringify(v, (_k, x) =>
  x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)

export async function readVault(text, password) {
  await sodium.ready
  const { body, ...header } = JSON.parse(text)
  const { passwordBox, recoveryBox, ...identity } = header
  const b = (s) => new Uint8Array(Buffer.from(s, 'base64'))
  const open = (box, key, aad) => sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, b(box.c), Buffer.from(canonical(aad)), b(box.n), key)
  const kek = argon2Sync('argon2id', {
    message: Buffer.from(password.normalize('NFKC')), nonce: b(header.salt), parallelism: 1, tagLength: 32,
    memory: header.kdf.memBytes / 1024, passes: header.kdf.ops,
  })
  const key = open(passwordBox, new Uint8Array(kek), { kind: 'password', ...identity })
  return JSON.parse(Buffer.from(open(body, key, { kind: 'body', ...header })).toString('utf8'))
}

export const openWithPassword = async (text, password) => (await readVault(text, password)).items.map((i) => i.title)
