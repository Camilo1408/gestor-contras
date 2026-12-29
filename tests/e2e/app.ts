import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type ElectronApplication, type Page, _electron, test as base } from '@playwright/test'

import { type Key, type Translate, translator } from '../../src/shared/i18n'

export const PASS = 'frase falsa de prueba 1'
export const NEW_PASS = 'otra frase falsa 2 distinta'

export interface Boveda { dir: string; app: ElectronApplication; page: Page; relaunch(): Promise<Page>; answerDialog(path: string): Promise<void> }

export const test = base.extend<{ boveda: Boveda; config: object }>({
  config: [{}, { option: true }],
  boveda: async ({ config }, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'boveda-e2e-'))
    await mkdir(join(dir, 'datos'))
    await writeFile(join(dir, 'datos', 'config.json'), JSON.stringify({ language: 'es', ...config }))
    const env = { ...process.env, BOVEDA_TEST_DIR: dir } as Record<string, string>
    delete env.ELECTRON_RUN_AS_NODE
    const b = {
      dir,
      async relaunch() {
        if (b.app) await b.app.close()
        b.app = await _electron.launch({ args: [process.env.BOVEDA_APP ?? '.'], env })
        b.page = await b.app.firstWindow()
        return b.page
      },
      answerDialog: (path: string) => b.app.evaluate(({ dialog }, p) => {
        dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [p] })) as typeof dialog.showOpenDialog
      }, path),
    } as Boveda
    await b.relaunch()
    await use(b)
    await b.app.close().catch(() => {})
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  },
})

const es = translator('es')

/** Las ayudas localizan los controles por su texto; `t` indica el idioma de la app. */
export async function create(page: Page, t: Translate = es): Promise<string> {
  await page.getByLabel(t('Contraseña maestra'), { exact: true }).fill(PASS)
  await page.getByLabel(t('Repítela')).fill(PASS)
  await page.getByRole('button', { name: t('Crear bóveda') }).click()
  const key = await page.getByTestId('recovery-key').innerText()
  await page.getByLabel(t('Ya la guardé en un lugar seguro')).check()
  await page.getByRole('button', { name: t('Continuar') }).click()
  return key
}

export async function unlock(page: Page, password = PASS, t: Translate = es) {
  await page.getByLabel(t('Contraseña maestra')).fill(password)
  await page.getByRole('button', { name: t('Abrir'), exact: true }).click()
}

export async function add(page: Page, type: Key, fields: Partial<Record<Key, string>>, t: Translate = es) {
  await page.getByRole('button', { name: t('Añadir'), exact: true }).click()
  await page.locator('.add-menu').getByRole('button', { name: t(type) }).click()
  for (const [label, value] of Object.entries(fields)) await page.locator('.editor').getByLabel(t(label as Key), { exact: true }).fill(value)
  await page.getByRole('button', { name: t('Guardar') }).click()
  await page.getByRole('heading', { level: 1, name: fields['Título'] }).waitFor()
}

export async function filesUnder(dir: string): Promise<string[]> {
  const all = await readdir(dir, { recursive: true, withFileTypes: true })
  return all.filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name))
}
export const readBytes = (path: string) => readFile(path).catch(() => Buffer.alloc(0))
