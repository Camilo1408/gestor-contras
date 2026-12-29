import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Key, translator } from '../../src/shared/i18n'
import { add, create, test } from './app'

// Regenera docs/capturas con datos inventados: CAPTURAS=1 npx playwright test capturas
test.skip(!process.env.CAPTURAS, 'Solo para regenerar las capturas de la documentación')

const TEXTS = {
  es: {
    user: 'ana', weak: 'Verano2024', blog: ['Blog personal', 'Sitio estático y su panel'], shop: ['Tienda en línea', 'Aplicación web y base de datos'],
    repo: 'Repositorio', blogPanel: 'Panel del blog', db: 'Base de datos', deploy: 'Panel de despliegue', backup: 'Respaldo del alojamiento', hosting: 'Alojamiento',
    mail: 'Correo de pruebas', mailUser: 'pruebas', admin: 'Administración', site: 'tienda', forum: 'Foro', library: 'Biblioteca', sample: 'ejemplo',
  },
  en: {
    user: 'ann', weak: 'Summer2024', blog: ['Personal blog', 'Static site and its dashboard'], shop: ['Online store', 'Web app and database'],
    repo: 'Repository', blogPanel: 'Blog dashboard', db: 'Database', deploy: 'Deployment dashboard', backup: 'Hosting backup', hosting: 'Hosting',
    mail: 'Test mailbox', mailUser: 'tests', admin: 'Administration', site: 'store', forum: 'Forum', library: 'Library', sample: 'sample',
  },
} as const

for (const lang of ['es', 'en'] as const) {
  test.describe(lang, () => {
    test.use({ config: { language: lang } })
    test('capturas de la documentación', async ({ boveda: b }) => {
      const { page } = b
      const t = translator(lang), x = TEXTS[lang]
      const out = lang === 'es' ? 'docs/capturas' : 'docs/en/screenshots'
      await mkdir(out, { recursive: true })
      const shot = async (name: string) => {
        await page.mouse.move(0, 0)
        await page.waitForTimeout(3000) // deja que desaparezcan avisos y animaciones
        await page.screenshot({ path: `${out}/${name}.png` })
      }
      const press = (key: Key) => page.getByRole('button', { name: t(key), exact: true }).click()
      const project = async ([name, description]: readonly [string, string]) => {
        await press('Nuevo proyecto')
        await page.getByLabel(t('Nombre')).fill(name)
        await page.getByLabel(t('Descripción')).fill(description)
        await press('Guardar')
        await page.getByRole('heading', { level: 1, name }).waitFor()
      }
      await page.emulateMedia({ colorScheme: 'light' })
      await shot('crear')
      await create(page, t)
      await project(x.blog)
      await add(page, 'Enlace', { 'Título': x.repo, 'Dirección web': 'https://git.example.com/blog' }, t)
      await add(page, 'Acceso', { 'Título': x.blogPanel, 'Usuario o correo': `${x.user}@example.com`, 'Contraseña': x.weak }, t)
      await project(x.shop)
      const soon = new Date(Date.now() + 12 * 86_400_000).toISOString().slice(0, 10)
      await add(page, 'API key', { 'Título': x.db, Servicio: 'Postgres', 'Nombre de la variable': 'DATABASE_URL', Valor: 'ejemplo-no-valido', Vence: soon }, t)
      await add(page, 'Enlace', { 'Título': x.deploy, 'Dirección web': 'https://panel.example.com' }, t)
      await add(page, 'Códigos', { 'Título': x.backup, Servicio: x.hosting, 'Códigos': 'aaaa-1111\nbbbb-2222\ncccc-3333' }, t)
      await add(page, 'Acceso', { 'Título': x.mail, 'Usuario o correo': `${x.mailUser}@example.com`, 'Contraseña': x.weak }, t)
      await add(page, 'Acceso', { 'Título': x.admin, 'Usuario o correo': `${x.user}@example.com`, 'Contraseña': 'vK7#pQ2!xR9$mW4z', 'Clave 2FA': 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 'Dirección web': `https://${x.site}.example.com` }, t)
      await press('Ver')
      await shot('proyecto')
      await page.emulateMedia({ colorScheme: 'dark' })
      await shot('proyecto-oscuro')
      await page.emulateMedia({ colorScheme: 'light' })
      await press('Generador')
      await shot('generador')
      await press('Revisión')
      await shot('revision')
      const csv = join(b.dir, `${x.sample}.csv`)
      await writeFile(csv, `name,url,username,password\n${x.forum},https://forum.example.com,${x.user},x1\n${x.library},https://library.example.com,${x.user},x2\n${x.admin},https://${x.site}.example.com,${x.user}@example.com,vK7#pQ2!xR9$mW4z\n`)
      await b.answerDialog(csv)
      await press('Importar')
      await press('Elegir archivo CSV')
      await shot('importar')
      await press('Ajustes')
      // La ruta real incluye el nombre de usuario de Windows.
      await page.locator('.path').first().evaluate((e, user) => { e.textContent = `C:\\Users\\${user}\\Documents\\Boveda\\boveda.vault` }, x.user)
      await shot('ajustes')
      await press('Bloquear')
      await shot('bloqueada')
    })
  })
}
