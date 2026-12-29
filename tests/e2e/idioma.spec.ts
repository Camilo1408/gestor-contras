import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Page, expect } from '@playwright/test'
import { en } from '../../src/shared/i18n/en'
import { type Key, translator } from '../../src/shared/i18n'
import { PASS, add, create, test, unlock } from './app'

const t = translator('en')
const spanish = Object.entries(en).filter(([es, text]) => es !== text && !es.includes('{') && es.length > 3).map(([es]) => es)

/** Busca textos en español en lo visible y en las etiquetas para lectores de pantalla. */
async function noSpanish(page: Page, where: string) {
  const texts = await page.evaluate(() => {
    const found: string[] = []
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) found.push(walk.currentNode.nodeValue ?? '')
    for (const e of document.querySelectorAll('[aria-label], [placeholder], [title]')) {
      for (const a of ['aria-label', 'placeholder', 'title']) found.push(e.getAttribute(a) ?? '')
    }
    return found.map((s) => s.trim()).filter(Boolean)
  })
  const bad = texts.filter((s) => s !== 'Español' && (/[áéíóúñ¿¡«»]/i.test(s) || spanish.includes(s)))
  expect(bad, where).toEqual([])
}

test.describe('en inglés', () => {
  test.use({ config: { language: 'en' } })

  test('ninguna pantalla queda en español', async ({ boveda: b }) => {
    const { page } = b
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await noSpanish(page, 'crear')
    await page.getByRole('button', { name: t('Ya tengo una bóveda') }).click()
    await noSpanish(page, 'abrir existente')
    await page.getByRole('button', { name: t('Volver') }).click()
    await page.getByLabel(t('Contraseña maestra'), { exact: true }).fill('corta')
    await page.getByLabel(t('Repítela')).fill('corta')
    await page.getByRole('button', { name: t('Crear bóveda') }).click()
    await expect(page.getByRole('alert')).toContainText('Use at least 14 characters.')
    await create(page, t)
    await noSpanish(page, 'vacía')

    await page.getByRole('button', { name: t('Nuevo proyecto') }).click()
    await noSpanish(page, 'proyecto nuevo')
    await page.getByLabel(t('Nombre')).fill('Shop')
    await page.getByRole('button', { name: t('Guardar') }).click()
    const items: [Key, Partial<Record<Key, string>>][] = [
      ['Acceso', { 'Título': 'Admin', 'Usuario o correo': 'ann', 'Contraseña': 'abc', 'Clave 2FA': 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 'Dirección web': 'https://shop.test' }],
      ['Acceso', { 'Título': 'Panel two', 'Contraseña': 'abc' }],
      ['API key', { 'Título': 'Database', Servicio: 'Postgres', Valor: 'x', Vence: '2020-01-01' }],
      ['Enlace', { 'Título': 'Repo', 'Dirección web': 'https://git.test' }],
      ['Códigos', { 'Título': 'Backup', 'Códigos': 'aaa\nbbb' }],
      ['Nota', { 'Título': 'Memo', Contenido: 'text' }],
    ]
    for (const [type, fields] of items) {
      await add(page, type, fields, t)
      await noSpanish(page, `detalle ${type}`)
      await page.getByRole('button', { name: t('Editar'), exact: true }).click()
      await noSpanish(page, `editar ${type}`)
      await page.getByRole('button', { name: t('Guardar') }).click()
      await page.getByRole('heading', { level: 1, name: fields['Título'] }).waitFor()
    }
    await expect(page.locator('.entry', { hasText: 'Backup' })).toContainText('2 unused')
    await page.locator('.entry', { hasText: 'Memo' }).click()
    await page.getByRole('button', { name: t('Eliminar'), exact: true }).click()
    await page.getByRole('button', { name: t('Eliminar para siempre') }).click()
    await expect(page.locator('.toast')).toHaveText('Deleted')

    await page.getByRole('button', { name: t('Generador') }).click()
    await noSpanish(page, 'generador')
    await page.getByRole('button', { name: t('Revisión') }).click()
    await expect(page.getByText(/expired \d+ days ago/)).toBeVisible()
    await noSpanish(page, 'revisión')

    const csv = join(b.dir, 'x.csv')
    await writeFile(csv, 'name,url,username,password\nForum,https://f.test,ann,p1\nNo password,https://n.test,ann,\n')
    await b.answerDialog(csv)
    await page.getByRole('button', { name: t('Importar'), exact: true }).click()
    await noSpanish(page, 'importar')
    await page.getByRole('button', { name: t('Elegir archivo CSV') }).click()
    await expect(page.getByText('Rows without a password skipped: 1.')).toBeVisible()
    await noSpanish(page, 'vista previa')
    await page.getByRole('button', { name: 'Import 1' }).click()
    await expect(page.getByText('1 login imported.')).toBeVisible()
    await noSpanish(page, 'importado')

    await page.getByRole('button', { name: t('Ajustes') }).click()
    await noSpanish(page, 'ajustes')
    await page.getByRole('button', { name: t('Bloquear'), exact: true }).click()
    await noSpanish(page, 'cerrada')
    await page.getByRole('button', { name: t('Olvidé la contraseña') }).click()
    await noSpanish(page, 'recuperar')
    await page.getByRole('button', { name: t('Volver') }).click()
    await unlock(page, 'incorrecta', t)
    await expect(page.getByRole('alert')).toContainText('The master password is not correct.')
  })
})

test('cambia de idioma al momento, sin perder lo escrito, y lo recuerda', async ({ boveda: b }) => {
  const { page } = b
  await page.getByLabel('Contraseña maestra', { exact: true }).fill(PASS)
  await page.getByTestId('language').selectOption('en')
  await expect(page.getByRole('heading', { name: 'Create your vault' })).toBeVisible()
  await expect(page.getByLabel('Master password', { exact: true })).toHaveValue(PASS)
  await create(page, t)
  await page.getByRole('button', { name: 'Settings' }).click()
  // Cambiar otro ajuste no debe tocar el idioma.
  await page.getByLabel('Lock when idle for').selectOption('10')
  await expect(page.locator('.toast')).toHaveText('Saved')
  const again = await b.relaunch()
  await expect(again.getByRole('heading', { name: 'Vault locked' })).toBeVisible()
  await unlock(again, PASS, t)
  await again.getByRole('button', { name: 'Settings' }).click()
  await expect(again.getByLabel('Lock when idle for')).toHaveValue('10')
  await again.getByTestId('language').selectOption('es')
  await expect(again.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible()
})
