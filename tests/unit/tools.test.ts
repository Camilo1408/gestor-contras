import { describe, expect, it } from 'vitest'
import { audit, isWeak } from '../../src/core/audit'
import { parseCsv } from '../../src/core/csv-import'
import { generate } from '../../src/core/generator'
import { totpCode } from '../../src/core/totp'
import type { Item } from '../../src/core/model'
import { login } from './helpers'

describe('generador', () => {
  it('respeta longitud y grupos', () => {
    for (let i = 0; i < 200; i++) {
      const p = generate({ mode: 'password', length: 12, upper: true, digits: true, symbols: true })
      expect(p).toHaveLength(12)
      for (const re of [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/]) expect(p).toMatch(re)
    }
    expect(generate({ mode: 'password', length: 40, upper: false, digits: false, symbols: false })).toMatch(/^[a-z]{40}$/)
  })
  it('reparte los caracteres de forma uniforme', () => {
    const counts = new Map<string, number>()
    for (let i = 0; i < 2000; i++) {
      for (const c of generate({ mode: 'password', length: 50, upper: false, digits: false, symbols: false })) counts.set(c, (counts.get(c) ?? 0) + 1)
    }
    const expected = 100_000 / 25
    expect(counts.size).toBe(25)
    for (const n of counts.values()) expect(Math.abs(n - expected) / expected).toBeLessThan(0.12)
  })
  it('crea frases aptas como contraseña maestra', () => {
    const p = generate({ mode: 'phrase', words: 5 })
    expect(p).toMatch(/^([a-z]{6}-){4}[a-z]{6}$/)
    expect(isWeak(p)).toBe(false)
  })
})

describe('2FA', () => {
  const uri = (alg: string, seed: string) => {
    const b32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
    const bits = [...Buffer.from(seed)].map((b) => b.toString(2).padStart(8, '0')).join('')
    const secret = bits.match(/.{1,5}/g)!.map((x) => b32[parseInt(x.padEnd(5, '0'), 2)]).join('')
    return `otpauth://totp/Prueba?secret=${secret}&algorithm=${alg}&digits=8&period=30`
  }
  const s = '1234567890'
  it.each([
    [59, 'SHA1', s.repeat(2), '94287082'], [1111111109, 'SHA1', s.repeat(2), '07081804'],
    [20000000000, 'SHA1', s.repeat(2), '65353130'],
    [59, 'SHA256', s.repeat(3) + '12', '46119246'], [1111111109, 'SHA256', s.repeat(3) + '12', '68084774'],
    [59, 'SHA512', s.repeat(6) + '1234', '90693936'], [1111111109, 'SHA512', s.repeat(6) + '1234', '25091201'],
  ])('RFC 6238 en t=%i con %s', (t, alg, seed, code) => {
    expect(totpCode(uri(alg, seed), t * 1000).code).toBe(code)
  })
  it('acepta claves con espacios y rechaza basura sin repetirla', () => {
    expect(totpCode('GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ', 59_000)).toEqual({ code: '287082', expiresAt: 60_000 })
    expect(() => totpCode('¡no-vale!')).toThrow(/2FA no es válida/)
    expect(() => totpCode('')).toThrow()
  })
})

describe('CSV', () => {
  it('lee el formato de Chrome con comillas, comas, saltos de línea y BOM', () => {
    const csv = '\uFEFFname,url,username,password,note\r\n"Uno, S.A.",https://www.uno.test/entrar,ana,"a""b,c\nd",hola\r\n,https://dos.test,,clave2,\r\nVacío,https://tres.test,ana,,\r\n'
    const { rows, skipped } = parseCsv(csv, [])
    expect(rows).toHaveLength(2)
    expect(rows[0]!.login).toMatchObject({ title: 'Uno, S.A.', password: 'a"b,c\nd', username: 'ana', notes: 'hola' })
    expect(rows[1]!.login.title).toBe('dos.test')
    expect(skipped).toBe(1)
  })
  it('marca duplicados con la bóveda y dentro del archivo, no los cambios de contraseña', () => {
    const csv = 'name,url,username,password\nA,https://ejemplo.test/x,ana,clave-falsa\nB,https://b.test,ana,x\nB,https://b.test,ana,x\nC,https://ejemplo.test,ana,otra'
    expect(parseCsv(csv, [login()]).rows.map((r) => r.duplicate)).toEqual([true, false, true, false])
  })
  it('rechaza archivos sin contraseñas', () => {
    expect(() => parseCsv('a,b\n1,2', [])).toThrow(/columna/)
  })
})

describe('revisión', () => {
  it('distingue débiles, repetidas y claves por vencer', () => {
    const a = login({ password: 'Verano2024' }), b = login({ password: 'Verano2024' })
    const ok = login({ password: 'vK7#pQ2!xR9$mW4z' })
    const now = new Date(2026, 0, 10, 15).getTime()
    const key = (expiresAt: string): Item => ({
      id: crypto.randomUUID(), type: 'apikey', title: 'k', projectId: null, tags: [], favorite: false, notes: '',
      variable: 'K', value: 'v', service: '', environment: 'production', expiresAt, createdAt: 1, updatedAt: 1, history: [],
    })
    const soon = key('2026-01-20'), past = key('2026-01-09'), far = key('2027-01-01'), never = key('')
    const r = audit([a, b, ok, soon, past, far, never], now)
    expect(r.reused).toEqual([[a.id, b.id]])
    expect(r.weak).not.toContain(ok.id)
    expect(r.expiring).toEqual([{ id: past.id, days: -1 }, { id: soon.id, days: 10 }])
  })
  it.each(['123456', 'password1234', 'aaaaaaaaaaaaaaaa', 'qwertyuiop', 'Verano2024', 'Montaña2025!'])('%s es débil', (p) => expect(isWeak(p)).toBe(true))
})
