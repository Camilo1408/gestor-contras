import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { atomicWrite, backup } from '../../src/main/storage'

let dir: string
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'boveda-')) })
afterEach(() => rm(dir, { recursive: true, force: true }))

it('reemplaza el archivo y no deja temporales', async () => {
  const p = join(dir, 'boveda.vault')
  await atomicWrite(p, 'uno', () => {})
  await atomicWrite(p, 'dos', () => {})
  expect(await readFile(p, 'utf8')).toBe('dos')
  expect(await readdir(dir)).toEqual(['boveda.vault'])
})

it('si la verificación falla conserva el archivo anterior', async () => {
  const p = join(dir, 'boveda.vault')
  await atomicWrite(p, 'bueno', () => {})
  await expect(atomicWrite(p, 'malo', () => { throw new Error('dañado') })).rejects.toThrow('dañado')
  expect(await readFile(p, 'utf8')).toBe('bueno')
  expect(await readdir(dir)).toEqual(['boveda.vault'])
})

it('un temporal a medio escribir de un corte anterior no afecta', async () => {
  const p = join(dir, 'boveda.vault')
  await atomicWrite(p, 'bueno', () => {})
  await writeFile(`${p}.corte.tmp`, 'medio')
  expect(await readFile(p, 'utf8')).toBe('bueno')
  await atomicWrite(p, 'nuevo', () => {})
  expect(await readFile(p, 'utf8')).toBe('nuevo')
})

it('conserva solo las copias más recientes y no toca otros archivos', async () => {
  const p = join(dir, 'boveda.vault')
  await backup(p, 10) // sin archivo todavía: no hace nada
  await writeFile(p, '0')
  const copies = join(dir, 'copias')
  for (let i = 1; i <= 13; i++) { await backup(p, 10); await writeFile(p, String(i)) }
  await writeFile(join(copies, 'mio.txt'), 'x')
  await backup(p, 10)
  const names = (await readdir(copies)).sort()
  expect(names).toContain('mio.txt')
  const vaults = names.filter((n) => n.endsWith('.vault'))
  expect(vaults).toHaveLength(10)
  expect(await readFile(join(copies, vaults.at(-1)!), 'utf8')).toBe('13')
})
