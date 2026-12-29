import { expect } from '@playwright/test'
import { add, create, test } from './app'

test('la interfaz está aislada y sin red', async ({ boveda: b }) => {
  await create(b.page)
  const r = await b.page.evaluate(async () => ({
    node: typeof (globalThis as any).require + typeof (globalThis as any).process,
    fetch: await fetch('https://example.com').then(() => 'pasó', () => 'bloqueado'),
    popup: window.open('https://example.com') === null,
    unknown: await window.boveda.call('constructor', []),
    badArgs: await window.boveda.call('unlock', [{ a: 1 }]),
    file: await window.boveda.call('openUrl', ['file:///C:/Windows/System32/calc.exe']),
    script: await window.boveda.call('openUrl', ['javascript:alert(1)']),
  }))
  expect(r).toMatchObject({
    node: 'undefinedundefined', fetch: 'bloqueado', popup: true,
    unknown: { ok: false }, badArgs: { ok: false, code: 'invalid' }, file: { ok: false }, script: { ok: false },
  })
  // También desde el proceso principal, sin pasar por la CSP.
  const main = await b.app.evaluate(({ session }) => session.defaultSession.fetch('https://example.com').then(() => 'pasó', () => 'bloqueado'))
  expect(main).toBe('bloqueado')
  await b.page.evaluate(() => { location.href = 'https://example.com' })
  await b.page.waitForTimeout(1000)
  const after = await b.app.evaluate(async ({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]!.webContents
    return { url: w.getURL(), text: await w.executeJavaScript('document.body.innerText') as string }
  })
  expect(after.url).toMatch(/^file:.*index\.html$/)
  expect(after.text).toContain('Bloquear')
})

test('se bloquea al bloquear Windows', async ({ boveda: b }) => {
  await create(b.page)
  await expect(b.page.getByRole('button', { name: 'Bloquear' })).toBeVisible()
  await b.app.evaluate(({ powerMonitor }) => { powerMonitor.emit('lock-screen') })
  await expect(b.page.getByRole('heading', { name: 'Bóveda cerrada' })).toBeVisible()
})

test.describe('portapapeles', () => {
  test.use({ config: { clipboardSeconds: 5 } })
  test('se marca como privado y se borra solo si no cambió', async ({ boveda: b }) => {
    // Usa el portapapeles real: solo se ejecuta si está vacío o si se pide de forma expresa.
    const empty = await b.app.evaluate(async ({ clipboard }) => (await clipboard.read()).every((i) => i.types.length === 0))
    test.skip(!empty && !process.env.BOVEDA_PRUEBA_PORTAPAPELES, 'Hay algo copiado; define BOVEDA_PRUEBA_PORTAPAPELES=1 para borrarlo y probar')
    try {
      await create(b.page)
      await add(b.page, 'Acceso', { 'Título': 'Ejemplo', 'Contraseña': 'ñandú-FALSO-€9' })
      const row = b.page.locator('.datum', { hasText: 'Contraseña' })
      await row.getByRole('button', { name: 'Copiar' }).click()
      await expect(b.page.locator('.toast')).toContainText('Copiado')
      const read = () => b.app.evaluate(({ clipboard }) => clipboard.readText())
      expect(await read()).toBe('ñandú-FALSO-€9')
      const flags = await b.app.evaluate(({ clipboard }) => Promise.all(
        ['ExcludeClipboardContentFromMonitorProcessing', 'CanIncludeInClipboardHistory', 'CanUploadToCloudClipboard', 'FormatoInexistente']
          .map((f) => clipboard.has(`electron application/osclipboard;format="${f}"`))))
      expect(flags).toEqual([true, true, true, false])
      await expect.poll(read, { timeout: 9000 }).toBe('')
      await row.getByRole('button', { name: 'Copiar' }).click()
      await expect.poll(read).toBe('ñandú-FALSO-€9')
      await b.app.evaluate(({ clipboard }) => clipboard.writeText('algo ajeno'))
      await b.page.waitForTimeout(6000)
      expect(await read()).toBe('algo ajeno')
    } finally {
      await b.app.evaluate(({ clipboard }) => clipboard.clear())
    }
  })
})
