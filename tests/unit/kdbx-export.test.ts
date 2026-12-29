import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { XMLParser } from './xml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { toKdbx } from '../../src/core/kdbx-export'
import type { Item, VaultData } from '../../src/core/model'
import { totpCode } from '../../src/core/totp'
import { VaultService } from '../../src/main/vault-service'
import { translator } from '../../src/shared/i18n'
import { TEST_KDF, TEST_LIMITS, login } from './helpers'

const PASS = 'frase falsa de prueba 1'
const SEED = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
const PROJECT = crypto.randomUUID()
const T = Date.UTC(2026, 0, 2, 3, 4, 5)
const base = () => ({ id: crypto.randomUUID(), projectId: PROJECT as string | null, tags: [] as string[], favorite: false, notes: '', createdAt: T, updatedAt: T, history: [] })
const nasty = 'ñ<&>"\' ]]> 日本 😀 \t fin'
const old = { type: 'login' as const, title: 'Correo', username: 'ana', password: 'ANTERIOR-1', url: '', totp: '', projectId: null, tags: [], favorite: false, notes: '' }
const items: Item[] = [
  login({ title: 'Correo', projectId: null, password: nasty, totp: SEED, notes: 'línea 1\nlínea 2', favorite: true, tags: ['a;b', 'casa'], updatedAt: T + 5000, history: [{ savedAt: T, content: old }] }),
  { ...base(), type: 'apikey', title: 'Base de datos', variable: 'DATABASE_URL', value: 'postgres://falso', service: 'Render', environment: 'staging', expiresAt: '2027-03-04' },
  { ...base(), type: 'link', title: 'Panel', url: 'https://tienda.test/p?a=1&b=2', description: 'Despliegue' },
  { ...base(), type: 'recovery', title: 'Respaldo', service: 'GitHub', codes: [{ code: 'aaa-111', used: true }, { code: 'bbb-222', used: false }] },
  { ...base(), type: 'note', title: 'Apuntes \u0007<x>', body: 'cuerpo de la nota' },
  login({ title: '2FA rara', projectId: PROJECT, totp: '¡no-vale!' }),
]
const data: VaultData = { schema: 1, items, tombstones: [], projects: [{ id: PROJECT, name: 'Tienda & más', description: 'Mi tienda', createdAt: T, updatedAt: T }] }

const CLI = 'C:/Program Files/KeePassXC/keepassxc-cli.exe'

describe.skipIf(!existsSync(CLI))('KeePassXC real', () => {
  let dir: string, file: string, xml: ReturnType<typeof XMLParser>
  const cli = (...args: string[]) => execFileSync(CLI, args, { input: `${PASS}\n`, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'kdbx-'))
    file = join(dir, 'x.kdbx')
    await writeFile(file, await toKdbx(data, PASS, { kdf: TEST_KDF }))
    xml = XMLParser(cli('export', '-q', '-f', 'xml', file))
  })
  afterAll(() => rm(dir, { recursive: true, force: true }))

  it('lee todos los campos sin pérdidas', () => {
    expect(xml.entries.map((e) => e.fields.Title).sort()).toEqual(['2FA rara', 'Apuntes <x>', 'Base de datos', 'Correo', 'Panel', 'Respaldo'])
    const by = (t: string) => xml.entries.find((e) => e.fields.Title === t)!
    expect(by('Correo').fields).toMatchObject({ UserName: 'ana', Password: nasty, URL: 'https://ejemplo.test', Notes: 'línea 1\nlínea 2' })
    expect(by('Correo').tags).toEqual(expect.arrayContaining(['Acceso', 'Favorito', 'a b', 'casa']))
    expect(by('Correo').history).toEqual(['ANTERIOR-1'])
    expect(by('Correo').group).toBe('Bóveda')
    expect(by('Base de datos')).toMatchObject({ group: 'Tienda & más', expires: true, fields: { UserName: 'DATABASE_URL', Password: 'postgres://falso', Servicio: 'Render', Entorno: 'Pruebas' } })
    expect(by('Panel').fields).toMatchObject({ URL: 'https://tienda.test/p?a=1&b=2', Notes: 'Despliegue' })
    expect(by('Respaldo').fields).toMatchObject({ 'Código 1 (usado)': 'aaa-111', 'Código 2': 'bbb-222', Servicio: 'GitHub' })
    expect(by('Apuntes <x>').fields.Notes).toBe('cuerpo de la nota')
    expect(by('2FA rara').fields['Clave 2FA sin reconocer']).toBe('¡no-vale!')
  })

  it('usa el idioma elegido para etiquetas y campos', async () => {
    const other = join(dir, 'en.kdbx')
    await writeFile(other, await toKdbx(data, PASS, { kdf: TEST_KDF, t: translator('en') }))
    const by = (t: string) => XMLParser(cli('export', '-q', '-f', 'xml', other)).entries.find((e) => e.fields.Title === t)!
    expect(by('Correo').tags).toEqual(expect.arrayContaining(['Login', 'Favorite']))
    expect(by('Base de datos').fields).toMatchObject({ Service: 'Render', Environment: 'Staging', Password: 'postgres://falso' })
    expect(by('Respaldo').fields).toMatchObject({ 'Code 1 (used)': 'aaa-111', 'Code 2': 'bbb-222' })
    expect(by('2FA rara').fields['Unrecognized 2FA key']).toBe('¡no-vale!')
  })

  it('genera los mismos códigos 2FA', () => {
    // Se compara antes y después por si cambia el periodo entre medias.
    const before = totpCode(SEED).code, got = cli('show', '-q', '-t', file, 'Correo').trim(), after = totpCode(SEED).code
    expect([before, after]).toContain(got)
  })

  it('usa Argon2id y rechaza otra contraseña', () => {
    expect(cli('db-info', '-q', file)).toMatch(/Argon2id/)
    expect(() => execFileSync(CLI, ['ls', '-q', file], { input: 'otra\n', stdio: 'pipe' })).toThrow()
  })
})

it('el servicio exige la contraseña, no sobrescribe y no deja nada en claro', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'boveda-'))
  try {
    const s = new VaultService({ vaultPath: join(dir, 'b', 'boveda.vault'), cloudFolder: null, format: { kdf: TEST_KDF, limits: TEST_LIMITS }, exportKdf: TEST_KDF })
    await s.create(PASS)
    await s.saveItem(null, { ...old, password: 'SECRETO-EXPORTADO' })
    const out = join(dir, 'x.kdbx')
    await expect(s.exportKdbx(out, 'no es la maestra')).rejects.toMatchObject({ code: 'wrong-password' })
    expect(existsSync(out)).toBe(false)
    expect(await s.exportKdbx(out, PASS)).toBe(1)
    const bytes = await readFile(out)
    for (const t of ['SECRETO-EXPORTADO', 'Correo']) for (const e of ['utf8', 'utf16le'] as const) expect(bytes.includes(Buffer.from(t, e))).toBe(false)
    await expect(s.exportKdbx(out, PASS)).rejects.toMatchObject({ code: 'exists' })
    expect(await readFile(out)).toEqual(bytes)
    expect((await readdir(dir)).sort()).toEqual(['b', 'x.kdbx'])
    s.lock()
    await expect(s.exportKdbx(join(dir, 'y.kdbx'), PASS)).rejects.toMatchObject({ code: 'locked' })
  } finally { await rm(dir, { recursive: true, force: true }) }
})
