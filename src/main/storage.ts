import { copyFile, mkdir, open, readFile, readdir, rename, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

export async function readIfExists(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

/** En Windows un antivirus o el cliente de la nube puede retener el archivo un instante. */
async function renameWithRetry(from: string, to: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await rename(from, to)
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? ''
      if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(code)) throw e
      await new Promise((r) => setTimeout(r, 40 * 2 ** attempt))
    }
  }
}

/** Escribe en un temporal, lo relee y verifica, y solo entonces reemplaza el archivo. */
export const atomicWrite = (path: string, text: string, verify: (written: string) => void): Promise<void> =>
  atomicWriteBytes(path, Buffer.from(text, 'utf8'), (written) => verify(written.toString('utf8')))

export async function atomicWriteBytes(path: string, data: Uint8Array, verify: (written: Buffer) => void): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const tmp = `${path}.${crypto.randomUUID()}.tmp`
  try {
    const file = await open(tmp, 'wx')
    try {
      await file.writeFile(data)
      // Algunas unidades virtuales no admiten sync; la relectura posterior sigue verificando el contenido.
      await file.sync().catch(() => {})
    } finally {
      await file.close()
    }
    verify(await readFile(tmp))
    await renameWithRetry(tmp, path)
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {})
    throw e
  }
}

const COPY = /^boveda-[\d-]+\.vault$/

/** Copia el archivo actual a `copias/` y conserva las `keep` más recientes. */
export async function backup(path: string, keep: number): Promise<void> {
  if ((await readIfExists(path)) === null) return
  const dir = join(dirname(path), 'copias')
  await mkdir(dir, { recursive: true })
  const names = (await readdir(dir)).filter((n) => COPY.test(n)).sort()
  const stamp = (t: number) => new Date(t).toISOString().replace(/\D/g, '-').replace(/-$/, '')
  let t = Date.now()
  // El nombre siempre avanza, aunque se guarde varias veces en el mismo milisegundo.
  const last = names.at(-1) ?? ''
  while (`boveda-${stamp(t)}.vault` <= last && t < Date.now() + 1000) t++
  const name = `boveda-${stamp(t)}.vault`
  await copyFile(path, join(dir, name))
  const all = [...new Set([...names, name])].sort()
  for (const old of all.slice(0, Math.max(0, all.length - keep))) await rm(join(dir, basename(old)), { force: true })
}
