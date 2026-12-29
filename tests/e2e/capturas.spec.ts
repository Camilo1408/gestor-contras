import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { add, create, test } from './app'

// Regenera docs/capturas con datos inventados: CAPTURAS=1 npx playwright test capturas
test.skip(!process.env.CAPTURAS, 'Solo para regenerar las capturas de la documentación')

test('capturas de la documentación', async ({ boveda: b }) => {
  const { page } = b
  const shot = async (name: string, p: Page = page) => {
    await p.mouse.move(0, 0)
    await p.waitForTimeout(3000) // deja que desaparezcan avisos y animaciones
    await p.screenshot({ path: `docs/capturas/${name}.png` })
  }
  const project = async (name: string, description: string) => {
    await page.getByRole('button', { name: 'Nuevo proyecto' }).click()
    await page.getByLabel('Nombre').fill(name)
    await page.getByLabel('Descripción').fill(description)
    await page.getByRole('button', { name: 'Guardar' }).click()
    await page.getByRole('heading', { level: 1, name }).waitFor()
  }
  await page.emulateMedia({ colorScheme: 'light' })
  await shot('crear')
  await create(page)
  await project('Blog personal', 'Sitio estático y su panel')
  await add(page, 'Enlace', { 'Título': 'Repositorio', 'Dirección web': 'https://git.example.com/blog' })
  await add(page, 'Acceso', { 'Título': 'Panel del blog', 'Usuario o correo': 'ana@example.com', 'Contraseña': 'Verano2024' })
  await project('Tienda en línea', 'Aplicación web y base de datos')
  const soon = new Date(Date.now() + 12 * 86_400_000).toISOString().slice(0, 10)
  await add(page, 'API key', { 'Título': 'Base de datos', Servicio: 'Postgres', 'Nombre de la variable': 'DATABASE_URL', Valor: 'ejemplo-no-valido', Vence: soon })
  await add(page, 'Enlace', { 'Título': 'Panel de despliegue', 'Dirección web': 'https://panel.example.com' })
  await add(page, 'Códigos', { 'Título': 'Respaldo del alojamiento', Servicio: 'Alojamiento', 'Códigos': 'aaaa-1111\nbbbb-2222\ncccc-3333' })
  await add(page, 'Acceso', { 'Título': 'Correo de pruebas', 'Usuario o correo': 'pruebas@example.com', 'Contraseña': 'Verano2024' })
  await add(page, 'Acceso', { 'Título': 'Administración', 'Usuario o correo': 'ana@example.com', 'Contraseña': 'vK7#pQ2!xR9$mW4z', 'Clave 2FA': 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 'Dirección web': 'https://tienda.example.com' })
  await page.getByRole('button', { name: 'Ver', exact: true }).click()
  await shot('proyecto')
  await page.emulateMedia({ colorScheme: 'dark' })
  await shot('proyecto-oscuro')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.getByRole('button', { name: 'Generador' }).click()
  await shot('generador')
  await page.getByRole('button', { name: 'Revisión' }).click()
  await shot('revision')
  const csv = join(b.dir, 'ejemplo.csv')
  await writeFile(csv, 'name,url,username,password\nForo,https://foro.example.com,ana,x1\nBiblioteca,https://biblioteca.example.com,ana,x2\nAdministración,https://tienda.example.com,ana@example.com,vK7#pQ2!xR9$mW4z\n')
  await b.answerDialog(csv)
  await page.getByRole('button', { name: 'Importar' }).click()
  await page.getByRole('button', { name: 'Elegir archivo CSV' }).click()
  await shot('importar')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  // La ruta real incluye el nombre de usuario de Windows.
  await page.locator('.path').first().evaluate((e) => { e.textContent = 'C:\\Users\\ana\\Documents\\Boveda\\boveda.vault' })
  await shot('ajustes')
  await page.getByRole('button', { name: 'Bloquear' }).click()
  await shot('bloqueada')
})
