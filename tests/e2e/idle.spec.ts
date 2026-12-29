import { expect } from '@playwright/test'
import { create, test } from './app'

test.use({ config: { autoLockMinutes: 1 } })
test('se bloquea sola sin actividad', async ({ boveda: b }) => {
  test.setTimeout(90_000)
  await create(b.page)
  // El ratón real de quien ejecuta la prueba cuenta como actividad.
  await b.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]!.setIgnoreMouseEvents(true) })
  await b.page.waitForTimeout(50_000)
  await expect(b.page.getByRole('button', { name: 'Bloquear' })).toBeVisible()
  await expect(b.page.getByRole('heading', { name: 'Bóveda cerrada' })).toBeVisible({ timeout: 15_000 })
})
