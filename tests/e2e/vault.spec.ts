import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { NEW_PASS, PASS, add, create, filesUnder, readBytes, test, unlock } from './app'

const entry = (page: import('@playwright/test').Page, name: string) => page.locator('.entry', { hasText: name })

test('crea, guarda, bloquea, reabre y no deja secretos en disco', async ({ boveda: b }) => {
  await create(b.page)
  await add(b.page, 'Acceso', { 'Título': 'Banco falso', 'Usuario o correo': 'ana', 'Contraseña': 'SECRETO-UNO-77' })
  await expect(b.page.locator('.pane')).not.toContainText('SECRETO')
  await b.page.getByRole('button', { name: 'Ver', exact: true }).click()
  await expect(b.page.locator('code.secret')).toHaveAttribute('aria-label', 'SECRETO-UNO-77')
  await b.page.keyboard.press('Control+l')
  await expect(b.page.getByRole('heading', { name: 'Bóveda cerrada' })).toBeVisible()
  await expect(b.page.locator('body')).not.toContainText('Banco falso')
  await unlock(b.page, 'incorrecta')
  await expect(b.page.getByRole('alert')).toContainText('no es correcta')
  const page = await b.relaunch()
  await unlock(page)
  await expect(entry(page, 'Banco falso')).toBeVisible()
  await b.app.close()
  const files = await filesUnder(b.dir)
  expect(files.some((f) => f.endsWith('boveda.vault'))).toBe(true)
  for (const f of files) {
    const bytes = await readBytes(f)
    for (const secret of ['SECRETO-UNO-77', 'Banco falso', PASS]) {
      for (const enc of ['utf8', 'utf16le'] as const) expect(bytes.includes(Buffer.from(secret, enc)), f).toBe(false)
    }
  }
})

test('recupera el acceso con la clave', async ({ boveda: b }) => {
  const key = await create(b.page)
  await add(b.page, 'Nota', { 'Título': 'Wi-Fi', Contenido: 'red falsa' })
  await b.page.getByRole('button', { name: 'Bloquear' }).click()
  await b.page.getByRole('button', { name: 'Olvidé la contraseña' }).click()
  await b.page.getByLabel('Clave de recuperación').fill(key)
  await b.page.getByLabel('Contraseña maestra nueva').fill(NEW_PASS)
  await b.page.getByLabel('Repítela').fill(NEW_PASS)
  await b.page.getByRole('button', { name: 'Recuperar y abrir' }).click()
  expect(await b.page.getByTestId('recovery-key').innerText()).not.toBe(key)
  await b.page.getByLabel('Ya la guardé').check()
  await b.page.getByRole('button', { name: 'Continuar' }).click()
  await expect(entry(b.page, 'Wi-Fi')).toBeVisible()
  await b.page.getByRole('button', { name: 'Bloquear' }).click()
  await unlock(b.page, NEW_PASS)
  await expect(entry(b.page, 'Wi-Fi')).toBeVisible()
})

test('los cinco tipos se agrupan en su proyecto', async ({ boveda: b }) => {
  const { page } = b
  await create(page)
  await page.getByRole('button', { name: 'Nuevo proyecto' }).click()
  await page.getByLabel('Nombre').fill('Tienda')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tienda' })).toBeVisible()
  await add(page, 'Acceso', { 'Título': 'Panel', 'Contraseña': 'x', 'Clave 2FA': 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' })
  await expect(page.getByTestId('totp')).toHaveText(/^\d{3} \d{3}\d+ s$/)
  await add(page, 'API key', { 'Título': 'Base de datos', 'Nombre de la variable': 'DATABASE_URL', Valor: 'postgres://falso', Vence: '2020-01-01' })
  await add(page, 'Enlace', { 'Título': 'Producción', 'Dirección web': 'https://tienda.test' })
  await add(page, 'Códigos', { 'Título': 'Respaldo', 'Códigos': 'aaa-111\nbbb-222' })
  await add(page, 'Nota', { 'Título': 'Apuntes', Contenido: 'texto' })
  await expect(page.locator('.entry')).toHaveCount(5)
  await entry(page, 'Respaldo').click()
  await page.getByLabel('Usado').first().click()
  await expect(entry(page, 'Respaldo')).toContainText('1 sin usar')
  await page.getByRole('searchbox').fill('respaldo tienda')
  await expect(page.locator('.entry')).toHaveCount(1)
  await page.getByRole('button', { name: 'Revisión' }).click()
  await expect(page.getByText(/venció hace/)).toBeVisible()
  await expect(page.locator('.block', { hasText: 'débiles' })).toContainText('Panel')
})

test('avisa antes de perder cambios y elimina con confirmación', async ({ boveda: b }) => {
  const { page } = b
  await create(page)
  await add(page, 'Nota', { 'Título': 'Uno', Contenido: 'a' })
  await add(page, 'Nota', { 'Título': 'Dos', Contenido: 'b' })
  await page.getByRole('button', { name: 'Editar' }).click()
  await page.getByLabel('Contenido').fill('cambio')
  await entry(page, 'Uno').click()
  await expect(page.getByText('Tienes cambios sin guardar.')).toBeVisible()
  await page.getByRole('button', { name: 'Seguir editando' }).click()
  await expect(page.getByLabel('Contenido')).toHaveValue('cambio')
  await entry(page, 'Uno').click()
  await page.getByRole('button', { name: 'Descartar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Uno' })).toBeVisible()
  await page.getByRole('button', { name: 'Eliminar' }).click()
  await page.getByRole('button', { name: 'Eliminar para siempre' }).click()
  await expect(page.locator('.entry')).toHaveCount(1)
})

test('importa un CSV de Chrome', async ({ boveda: b }) => {
  const { page } = b
  await create(page)
  const csv = join(b.dir, 'Chrome.csv')
  await writeFile(csv, 'name,url,username,password,note\nUno,https://uno.test,ana,clave-a,\nUno,https://uno.test,ana,clave-a,\nDos,https://dos.test,ana,clave-b,\n')
  await b.answerDialog(csv)
  await page.getByRole('button', { name: 'Importar' }).click()
  await page.getByRole('button', { name: 'Elegir archivo CSV' }).click()
  await expect(page.getByRole('cell', { name: 'Ya existe' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Importar 2' }).click()
  await expect(page.getByText('2 accesos importados.')).toBeVisible()
  await expect(page.locator('.entry')).toHaveCount(2)
})

test('copia en la nube, y otro equipo la abre', async ({ boveda: b }) => {
  const { page } = b
  const cloud = join(b.dir, 'nube')
  await mkdir(cloud)
  await create(page)
  await b.answerDialog(cloud)
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Elegir carpeta' }).click()
  await expect(page.locator('.sync')).toHaveText('Nube al día')
  await add(page, 'Nota', { 'Título': 'Compartida', Contenido: 'x' })
  await expect(page.locator('.sync')).toHaveText('Nube al día')
  await page.getByRole('button', { name: 'Bloquear' }).click()
  const copy = join(b.dir, 'otro.vault')
  await copyFile(join(cloud, 'boveda.vault'), copy)
  await b.answerDialog(copy)
  await page.getByRole('button', { name: 'Restaurar una copia' }).click()
  await page.getByRole('button', { name: 'Elegir archivo' }).click()
  await page.getByLabel('Contraseña maestra de ese archivo').fill(PASS)
  await page.getByRole('button', { name: 'Abrir', exact: true }).click()
  await expect(entry(page, 'Compartida')).toBeVisible()
})
