// Prueba la app ya empaquetada: node scripts/smoke-installed.mjs <ruta a Boveda.exe>
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const exe = process.argv[2]
const dir = mkdtempSync(join(tmpdir(), 'boveda-inst-'))
const vaultPath = join(dir, 'Boveda', 'boveda.vault')
mkdirSync(join(dir, 'datos'))
writeFileSync(join(dir, 'datos', 'config.json'), JSON.stringify({ vaultPath }))
const PASS = 'frase falsa de prueba 1'
const port = 9300 + Math.floor(Math.random() * 500)

// Con los fusibles puestos, estas variables no deben cambiar nada.
const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_OPTIONS: '--no-existe', BOVEDA_TEST_DIR: join(dir, 'ignorada') }
const child = spawn(exe, [`--user-data-dir=${join(dir, 'datos')}`, `--remote-debugging-port=${port}`], { env, stdio: 'ignore' })
let browser
try {
  for (let i = 0; !browser; i++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`) } catch (e) { if (i > 40) throw e; await new Promise((r) => setTimeout(r, 250)) }
  }
  const page = browser.contexts()[0].pages()[0]
  const call = async (method, ...args) => {
    const r = await page.evaluate(([m, a]) => window.boveda.call(m, a), [method, args])
    if (!r.ok) throw new Error(`${method}: ${r.message}`)
    return r.value
  }
  // Nunca tocar la bóveda real.
  assert.equal((await call('settings')).vaultPath, vaultPath)
  assert.equal((await call('status')).phase, 'none')
  const { language, locale } = await call('settings')
  assert.equal(language, 'auto')
  const system = execFileSync('powershell.exe', ['-NoProfile', '-Command', '(Get-WinUserLanguageList)[0].LanguageTag']).toString().trim()
  assert.equal(locale, /^es/i.test(system) ? 'es' : 'en', `idioma del sistema: ${system}`)
  console.log(`idioma automático: ${system} -> ${locale}`)
  let t = performance.now()
  await call('create', PASS)
  console.log(`crear: ${Math.round(performance.now() - t)} ms`)
  const file = JSON.parse(readFileSync(vaultPath, 'utf8'))
  assert.deepEqual(file.kdf, { alg: 'argon2id13', memBytes: 256 * 1024 * 1024, ops: 3 })
  const note = (title) => ({ type: 'note', title, body: 'SECRETO-INSTALADO', projectId: null, tags: [], favorite: false, notes: '' })
  await call('saveItem', null, note('Antes'))
  const copy = join(dir, 'usb.vault')
  copyFileSync(vaultPath, copy)
  await call('saveItem', null, note('Después'))
  await call('lock')
  for (const [lang, message] of [['en', /is not correct/], ['es', /no es correcta/]]) {
    await call('saveSettings', { language: lang })
    await assert.rejects(call('unlock', 'incorrecta del todo'), message)
  }
  t = performance.now()
  await call('unlock', PASS)
  console.log(`abrir: ${Math.round(performance.now() - t)} ms`)
  assert.equal((await call('snapshot')).items.length, 2)

  const ps = `$ids=@(Get-CimInstance Win32_Process -Filter "Name='Boveda.exe'" | % ProcessId); @(Get-NetTCPConnection -ErrorAction SilentlyContinue | ? { $ids -contains $_.OwningProcess -and $_.RemoteAddress -notin '127.0.0.1','0.0.0.0','::','::1' }).Count`
  const connections = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps]).toString().trim()
  assert.equal(connections, '0')
  console.log('conexiones externas: 0')

  await call('lock')
  await browser.close().catch(() => {})
  execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 500))
  assert.ok(!existsSync(join(dir, 'ignorada')))
  // Restaurar: la copia sustituye al archivo y debe abrir con la contraseña.
  const { openWithPassword } = await import('./open-copy.mjs')
  assert.deepEqual(await openWithPassword(readFileSync(copy, 'utf8'), PASS), ['Antes'])
  const walk = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name))
  for (const f of walk(dir)) {
    const b = readFileSync(f)
    for (const s of ['SECRETO-INSTALADO', PASS]) for (const e of ['utf8', 'utf16le']) assert.ok(!b.includes(Buffer.from(s, e)), f)
  }
  console.log('sin secretos en disco; copia restaurable')
} finally {
  try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* ya cerrada */ }
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
