import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ItemContent } from '../../src/core/model'
import { openWithPassword } from '../../src/core/vault-format'
import { VaultService } from '../../src/main/vault-service'
import { TEST_KDF, TEST_LIMITS } from './helpers'

const PASS = 'frase falsa de prueba 1', NEW = 'otra frase falsa 2 distinta'
const format = { kdf: TEST_KDF, limits: TEST_LIMITS }
let root: string, cloud: string
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'boveda-')); cloud = join(root, 'nube'); await mkdir(cloud) })
afterEach(() => rm(root, { recursive: true, force: true }))

const make = (name: string, cloudFolder: string | null = null) =>
  new VaultService({ vaultPath: join(root, name, 'boveda.vault'), cloudFolder, format })
const cloudFile = () => join(cloud, 'boveda.vault')
const account = (over: object = {}): ItemContent => ({
  type: 'login', title: 'Correo', username: 'ana', password: 'SECRETO-1', url: '', totp: '',
  projectId: null, tags: [], favorite: false, notes: '', ...over,
})
const titles = (s: VaultService) => s.snapshot().items.map((i) => i.title).sort()

describe('servicio local', () => {
  it('crea, guarda, bloquea y vuelve a abrir', async () => {
    const s = make('a')
    expect((await s.status()).phase).toBe('none')
    await expect(s.create('corta')).rejects.toMatchObject({ code: 'weak-password' })
    await expect(s.create('aaaaaaaaaaaaaaaaaaaa')).rejects.toMatchObject({ code: 'weak-password' })
    await s.create(PASS)
    const id = await s.saveItem(null, account())
    s.lock()
    expect((await s.status()).phase).toBe('locked')
    expect(() => s.snapshot()).toThrow(/bloqueada/)
    await expect(s.unlock('incorrecta del todo')).rejects.toMatchObject({ code: 'wrong-password' })
    await s.unlock(PASS)
    expect(s.secret({ id, field: 'password' })).toBe('SECRETO-1')
    await expect(make('a').create(PASS)).rejects.toMatchObject({ code: 'exists' })
  })

  it('la lista y el detalle no exponen secretos', async () => {
    const s = make('a')
    await s.create(PASS)
    const base = { projectId: null, tags: [], favorite: false, notes: '' }
    const totp = 'GEZDGNBVGY3TQOJQ'
    const ids = [
      await s.saveItem(null, account({ totp })),
      await s.saveItem(null, { ...base, type: 'apikey', title: 'k', variable: 'K', value: 'SECRETO-2', service: '', environment: 'staging', expiresAt: '' }),
      await s.saveItem(null, { ...base, type: 'recovery', title: 'r', service: '', codes: [{ code: 'SECRETO-3', used: false }] }),
      await s.saveItem(null, { ...base, type: 'note', title: 'n', body: 'SECRETO-4' }),
    ]
    await s.saveItem(ids[0]!, account({ password: 'SECRETO-5', totp }))
    const seen = JSON.stringify([s.snapshot(), ids.map((i) => s.detail(i)), s.audit()])
    expect(seen).not.toMatch(/SECRETO/)
    expect(seen).not.toContain(totp)
    expect(s.secret({ id: ids[0]!, field: 'password', version: 0 })).toBe('SECRETO-1')
    await s.restoreVersion(ids[0]!, 0)
    expect(s.secret({ id: ids[0]!, field: 'password' })).toBe('SECRETO-1')
  })

  it('bloquear durante un guardado no daña el archivo ni reabre la bóveda', async () => {
    const s = make('a')
    await s.create(PASS)
    const saving = s.saveItem(null, account())
    await new Promise((r) => setImmediate(r))
    s.lock()
    await saving.catch(() => {})
    await s.idle()
    expect(s.isOpen).toBe(false)
    await s.unlock(PASS)
  })

  it('guardados simultáneos no se pisan', async () => {
    const s = make('a')
    await s.create(PASS)
    await Promise.all(Array.from({ length: 15 }, (_, i) => s.saveItem(null, account({ title: `t${i}` }))))
    s.lock(); await s.unlock(PASS)
    expect(s.snapshot().items).toHaveLength(15)
    expect(await readdir(join(root, 'a', 'copias'))).toHaveLength(10)
  })

  it('recupera el acceso y emite una clave nueva', async () => {
    const s = make('a')
    const { recoveryKey } = await s.create(PASS)
    await s.saveItem(null, account())
    s.lock()
    const r = await s.recover(recoveryKey, NEW)
    expect(r.recoveryKey).not.toBe(recoveryKey)
    expect(titles(s)).toEqual(['Correo'])
    s.lock()
    await expect(s.unlock(PASS)).rejects.toThrow()
    await expect(s.recover(recoveryKey, NEW)).rejects.toMatchObject({ code: 'bad-recovery-key' })
    await s.unlock(NEW)
  })

  it('cambiar la contraseña exige la actual', async () => {
    const s = make('a')
    await s.create(PASS)
    await expect(s.changePassword('no es la actual', NEW)).rejects.toMatchObject({ code: 'wrong-password' })
    await s.changePassword(PASS, NEW)
    await s.saveItem(null, account())
    s.lock(); await s.unlock(NEW)
    expect(titles(s)).toEqual(['Correo'])
  })

  it('restaura una copia y guarda la actual', async () => {
    const s = make('a')
    await s.create(PASS)
    await s.saveItem(null, account())
    const copy = join(root, 'usb.vault')
    await copyFile(s.vaultPath, copy)
    await s.saveItem(null, account({ title: 'Después' }))
    s.lock()
    await expect(s.adopt(copy, 'equivocada larga')).rejects.toThrow()
    await s.adopt(copy, PASS)
    expect(titles(s)).toEqual(['Correo'])
  })

  it('mueve la bóveda sin perderla y borra proyectos sin borrar su contenido', async () => {
    const s = make('a')
    await s.create(PASS)
    const projectId = await s.saveProject(null, { name: 'Web', description: '' })
    await s.saveItem(null, account({ projectId }))
    await s.deleteProject(projectId)
    expect(s.snapshot().items[0]!.projectId).toBeNull()
    const dest = join(root, 'nuevo')
    await mkdir(dest)
    await s.moveTo(dest, async () => {})
    await s.saveItem(null, account({ title: 'Otro' }))
    expect(await readdir(join(root, 'a'))).toEqual(['copias'])
    s.lock(); await s.unlock(PASS)
    expect(titles(s)).toEqual(['Correo', 'Otro'])
  })

  it('importa todo en un solo guardado', async () => {
    const s = make('a')
    await s.create(PASS)
    const p = s.prepareImport('x.csv', 'name,url,username,password\nA,,a,SECRETO-A\nB,,b,SECRETO-B\n')
    expect(JSON.stringify(p)).not.toContain('SECRETO')
    expect(await s.confirmImport([0, 1], null)).toBe(2)
    expect(titles(s)).toEqual(['A', 'B'])
    await expect(s.confirmImport([0], null)).rejects.toThrow()
  })
})

describe('nube con dos equipos', () => {
  const pair = async () => {
    const a = make('a', cloud)
    await a.create(PASS)
    await a.idle()
    const b = make('b', cloud)
    await b.adopt(cloudFile(), PASS)
    await b.idle()
    return { a, b }
  }

  it('propaga altas, ediciones simultáneas y borrados', async () => {
    const { a, b } = await pair()
    const id = await a.saveItem(null, account())
    await a.idle(); await b.sync()
    expect(titles(b)).toEqual(['Correo'])
    await a.setCloudFolder(null) // A trabaja sin conexión
    await a.saveItem(id, account({ password: 'de A' }))
    await new Promise((r) => setTimeout(r, 5))
    await b.saveItem(id, account({ password: 'de B' }))
    await b.idle()
    await a.setCloudFolder(cloud); await b.sync()
    for (const s of [a, b]) {
      expect(s.secret({ id, field: 'password' })).toBe('de B')
      expect(s.detail(id).history.map((_, version) => s.secret({ id, field: 'password', version }))).toContain('de A')
    }
    const old = await readFile(cloudFile(), 'utf8')
    await b.deleteItem(id); await b.idle(); await a.sync()
    expect(titles(a)).toEqual([])
    await writeFile(cloudFile(), old) // la nube devuelve una copia antigua
    await a.sync(); await b.sync()
    expect([titles(a), titles(b)]).toEqual([[], []])
  })

  it('una copia dañada o de otra bóveda no se toca ni afecta a la local', async () => {
    const { a } = await pair()
    await a.saveItem(null, account()); await a.idle()
    const good = await readFile(cloudFile(), 'utf8')
    const f = JSON.parse(good); f.body.c = 'AAAA' + f.body.c.slice(4)
    const other = make('c'); await other.create(PASS)
    for (const [text, state] of [
      [good.slice(0, 100), 'damaged'], ['', 'damaged'], [JSON.stringify(f), 'damaged'],
      [await readFile(other.vaultPath, 'utf8'), 'other-vault'],
    ] as const) {
      await writeFile(cloudFile(), text)
      expect((await a.sync()).state).toBe(state)
      expect(await readFile(cloudFile(), 'utf8')).toBe(text)
      expect(titles(a)).toEqual(['Correo'])
    }
  })

  it('sin carpeta sigue guardando en local y se recupera después', async () => {
    const { a } = await pair()
    await rm(cloud, { recursive: true })
    await a.saveItem(null, account())
    expect((await a.sync()).state).toBe('unavailable')
    await mkdir(cloud)
    expect((await a.sync()).state).toBe('ok')
    a.lock(); await a.unlock(PASS)
    expect(titles(a)).toEqual(['Correo'])
  })

  it('tras cambiar la contraseña en un equipo, el otro la pide y la adopta', async () => {
    const { a, b } = await pair()
    await a.changePassword(PASS, NEW)
    await a.saveItem(null, account()); await a.idle()
    expect((await a.status()).sync.state).toBe('ok')
    await b.saveItem(null, account({ title: 'De B' })); await b.idle()
    expect((await b.status()).sync.state).toBe('needs-password')
    await expect(b.sync(PASS)).rejects.toMatchObject({ code: 'wrong-password' })
    expect((await b.sync(NEW)).state).toBe('ok')
    expect(titles(b)).toEqual(['Correo', 'De B'])
    b.lock()
    await expect(b.unlock(PASS)).rejects.toThrow()
    await b.unlock(NEW); await b.idle(); await a.sync()
    expect(titles(a)).toEqual(['Correo', 'De B'])
  })

  it('bloquear mientras adopta otra contraseña nunca escribe con una llave borrada', async () => {
    const { a, b } = await pair()
    await b.setCloudFolder(null)
    await b.saveItem(null, account({ title: 'Solo en B' }))
    await a.changePassword(PASS, NEW); await a.idle()
    const c = new VaultService({ vaultPath: b.vaultPath, cloudFolder: null, format })
    await c.unlock(PASS)
    await c.setCloudFolder(cloud)
    const before = await readFile(c.vaultPath, 'utf8')
    const syncing = c.sync(NEW).catch(() => {})
    while ((await readFile(c.vaultPath, 'utf8').catch(() => before)) === before && c.isOpen) {
      await new Promise((r) => setImmediate(r))
      if ((await readdir(join(root, 'b'))).some((n) => n.endsWith('.tmp'))) c.lock()
    }
    c.lock()
    await syncing; await c.idle()
    for (const path of [cloudFile(), c.vaultPath]) {
      await expect(openWithPassword(await readFile(path, 'utf8'), NEW, format)).resolves.toBeTruthy()
    }
  })

  it('combina duplicados creados por el cliente de la nube y los aparta', async () => {
    const { a, b } = await pair()
    await a.setCloudFolder(null)
    await b.setCloudFolder(null)
    await b.saveItem(null, account({ title: 'En duplicado' }))
    await copyFile(b.vaultPath, join(cloud, 'boveda (1).vault'))
    await writeFile(join(cloud, 'ajeno.vault'), 'nada')
    await a.setCloudFolder(cloud)
    expect((await a.status()).sync.conflictCopies).toBe(1)
    expect(await a.mergeCopies()).toEqual({ merged: 1, skipped: 0 })
    expect(titles(a)).toEqual(['En duplicado'])
    expect((await a.status()).sync.conflictCopies).toBe(0)
    expect(await readdir(join(cloud, 'combinadas'))).toHaveLength(1)
  })
})
