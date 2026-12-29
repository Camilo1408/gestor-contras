import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { PASS, add, create, readBytes, test } from './app'

const CLI = 'C:/Program Files/KeePassXC/keepassxc-cli.exe'

test('exporta a KeePassXC con los parámetros reales', async ({ boveda: b }) => {
  const { page } = b, out = join(b.dir, 'salida')
  await create(page)
  await add(page, 'Acceso', { 'Título': 'Panel', 'Usuario o correo': 'ana', 'Contraseña': 'SECRETO-KDBX' })
  await b.app.evaluate(({ dialog, shell }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
    shell.showItemInFolder = () => {}
  }, out)
  await page.getByRole('button', { name: 'Ajustes' }).click()
  const form = page.locator('form', { hasText: 'Exportar a KeePassXC' })
  await form.getByLabel('Confirma tu contraseña maestra').fill('equivocada')
  await form.getByRole('button', { name: 'Exportar' }).click()
  await expect(page.locator('.toast.error')).toContainText('no es correcta')
  await form.getByLabel('Confirma tu contraseña maestra').fill(PASS)
  await form.getByRole('button', { name: 'Exportar' }).click()
  await expect(form.getByText('1 elemento exportado.')).toBeVisible({ timeout: 25_000 })
  const file = `${out}.kdbx`
  expect((await readBytes(file)).includes('SECRETO-KDBX')).toBe(false)
  test.skip(!existsSync(CLI), 'KeePassXC no está instalado')
  const cli = (...a: string[]) => execFileSync(CLI, a, { input: `${PASS}\n`, encoding: 'utf8' })
  expect(cli('show', '-q', '-s', '-a', 'Password', file, 'Panel').trim()).toBe('SECRETO-KDBX')
  expect(cli('db-info', '-q', file)).toMatch(/Argon2id.*(131072|128)/)
})
