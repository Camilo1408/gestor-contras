import { describe, expect, it } from 'vitest'
import { deriveFromPassword, open, ready, seal, fromB64, toB64 } from '../../src/core/crypto'
import {
  createVault, decodeWithSession, encodeVault, openWithPassword, openWithRecovery, parseVaultFile, rotateKeys,
} from '../../src/core/vault-format'
import { emptyVault } from '../../src/core/model'
import { TEST_KDF, TEST_LIMITS, login } from './helpers'

const PASS = 'contraseña de prueba 1'
const opts = { limits: TEST_LIMITS }
const make = async () => {
  const data = emptyVault()
  data.items.push(login({ title: 'Banco falso', password: 'SECRETO-FALSO-123' }))
  return { data, ...(await createVault(PASS, data, { kdf: TEST_KDF })) }
}

describe('primitivas', () => {
  it('Argon2id coincide con la implementación de Node', async () => {
    await ready()
    const key = deriveFromPassword('password', new Uint8Array(16).fill(7), TEST_KDF)
    const { argon2Sync } = await import('node:crypto')
    const expected = argon2Sync('argon2id', {
      message: Buffer.from('password'), nonce: Buffer.alloc(16, 7), parallelism: 1,
      tagLength: 32, memory: TEST_KDF.memBytes / 1024, passes: TEST_KDF.ops,
    })
    expect(Buffer.from(key).toString('hex')).toBe(expected.toString('hex'))
  })

  it('XChaCha20-Poly1305 descifra el vector del borrador IETF', async () => {
    await ready()
    const hex = (s: string) => new Uint8Array(Buffer.from(s, 'hex'))
    const box = {
      n: toB64(hex('404142434445464748494a4b4c4d4e4f5051525354555657')),
      c: toB64(hex(
        'bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52e' +
        'c0875924c1c7987947deafd8780acf49')),
    }
    const key = hex('808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f')
    const plain = open(box, key, hex('50515253c0c1c2c3c4c5c6c7'))
    expect(Buffer.from(plain).toString()).toMatch(/^Ladies and Gentlemen of the class of '99/)
  })

  it('usa un nonce distinto en cada cifrado', async () => {
    await ready()
    const k = new Uint8Array(32), a = new Uint8Array()
    expect(seal(k, k, a).n).not.toBe(seal(k, k, a).n)
  })
})

describe('bóveda', () => {
  it('abre con la contraseña y con la clave de recuperación', async () => {
    const v = await make()
    expect((await openWithPassword(v.text, PASS, opts)).data).toEqual(v.data)
    expect((await openWithRecovery(v.text, v.recoveryKey)).data).toEqual(v.data)
    const sloppy = v.recoveryKey.toLowerCase().replaceAll('-', ' ')
    expect((await openWithRecovery(v.text, sloppy)).data).toEqual(v.data)
  })

  it('normaliza acentos escritos de formas distintas', async () => {
    const v = await make()
    await expect(openWithPassword(v.text, PASS.normalize('NFD'), opts)).resolves.toBeTruthy()
  })

  it('no contiene secretos ni títulos en claro', async () => {
    const v = await make()
    expect(v.text).not.toContain('SECRETO-FALSO-123')
    expect(v.text).not.toContain('Banco falso')
  })

  it('rechaza contraseña y clave incorrectas', async () => {
    const v = await make()
    await expect(openWithPassword(v.text, 'otra contraseña larga', opts)).rejects.toMatchObject({ code: 'wrong-password' })
    const typo = (v.recoveryKey[0] === 'A' ? 'B' : 'A') + v.recoveryKey.slice(1)
    await expect(openWithRecovery(v.text, typo)).rejects.toMatchObject({ code: 'bad-recovery-key' })
    const other = await make()
    await expect(openWithRecovery(v.text, other.recoveryKey)).rejects.toMatchObject({ code: 'bad-recovery-key' })
  })

  it('detecta cualquier campo alterado', async () => {
    const v = await make()
    const flip = (s: string) => { const b = fromB64(s); b[0]! ^= 1; return toB64(b) }
    const cases: Array<(f: any) => void> = [
      (f) => { f.vaultId = crypto.randomUUID() },
      (f) => { f.keyId = crypto.randomUUID() },
      (f) => { f.keyCreatedAt += 1 },
      (f) => { f.salt = flip(f.salt) },
      (f) => { f.kdf.ops += 1 },
      (f) => { f.passwordBox.c = flip(f.passwordBox.c) },
      (f) => { f.recoveryBox.c = flip(f.recoveryBox.c) },
      (f) => { f.body.n = flip(f.body.n) },
      (f) => { f.body.c = flip(f.body.c) },
    ]
    for (const change of cases) {
      const f = JSON.parse(v.text); change(f)
      await expect(openWithPassword(JSON.stringify(f), PASS, opts), change.toString()).rejects.toThrow()
    }
  })

  it('rechaza archivos truncados y parámetros fuera de rango', async () => {
    const v = await make()
    for (const n of [0, 10, v.text.length >> 1, v.text.length - 2]) {
      await expect(openWithPassword(v.text.slice(0, n), PASS, opts)).rejects.toMatchObject({ code: 'damaged' })
    }
    // Sin límites de prueba, los parámetros ligeros no se aceptan.
    await expect(openWithPassword(v.text, PASS)).rejects.toMatchObject({ code: 'damaged' })
    const f = JSON.parse(v.text); f.kdf.memBytes = 2 ** 40
    await expect(openWithPassword(JSON.stringify(f), PASS)).rejects.toMatchObject({ code: 'damaged' })
  })

  it('se niega a cifrar con una llave ya borrada', async () => {
    const v = await make()
    v.session.key.fill(0)
    expect(() => encodeVault(v.session, v.data)).toThrow()
  })

  it('al rotar las llaves dejan de servir la contraseña y la recuperación anteriores', async () => {
    const v = await make()
    const r = await rotateKeys(v.session, 'una contraseña distinta', { kdf: TEST_KDF })
    const text = encodeVault(r.session, v.data)
    expect(parseVaultFile(text).vaultId).toBe(v.session.header.vaultId)
    expect(parseVaultFile(text).keyId).not.toBe(v.session.header.keyId)
    await expect(openWithPassword(text, PASS, opts)).rejects.toThrow()
    await expect(openWithRecovery(text, v.recoveryKey)).rejects.toThrow()
    expect(() => decodeWithSession(text, v.session)).toThrow()
    expect((await openWithPassword(text, 'una contraseña distinta', opts)).data).toEqual(v.data)
    expect((await openWithRecovery(text, r.recoveryKey)).data).toEqual(v.data)
  })
})
