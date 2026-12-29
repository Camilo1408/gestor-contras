import kdbxweb from 'kdbxweb'
import { type Key, type Translate, translator } from '../shared/i18n'
import type { KdfParams } from './crypto'
import { VaultError } from './errors'
import { deriveForKdbx } from './kdbx-kdf'
import type { Item, ItemContent, VaultData } from './model'
import { totpUri } from './totp'

export type DeriveBytes = (bytes: Uint8Array, salt: Uint8Array, kdf: KdfParams) => Promise<Uint8Array>
type Entry = ReturnType<kdbxweb.Kdbx['createEntry']>

const { Consts, Credentials, Int64, Kdbx, KdbxUuid, ProtectedValue, VarDictionary, CryptoEngine } = kdbxweb

export const KDBX_KDF: KdfParams = { alg: 'argon2id13', memBytes: 128 * 1024 * 1024, ops: 3 }

const TYPE_TAG: Record<ItemContent['type'], Key> = { login: 'Acceso', apikey: 'API key', link: 'Enlace', recovery: 'Códigos', note: 'Nota' }
const ENVIRONMENT = { production: 'Producción', staging: 'Pruebas', development: 'Desarrollo' } as const
/** Iconos estándar de KeePass: llave, consola, mundo, lista y nota. */
const ICON = { login: 0, apikey: 30, link: 1, recovery: 44, note: 7 } as const

/** XML 1.0 no admite caracteres de control ni sustitutos sueltos. */
// eslint-disable-next-line no-control-regex
const clean = (s: string) => s.toWellFormed().replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')
const hidden = (s: string) => ProtectedValue.fromString(s)
const uuidOf = (id: string) => new KdbxUuid(new Uint8Array(Buffer.from(id.replaceAll('-', ''), 'hex')).buffer)

function fill(entry: Entry, c: ItemContent, t: Translate) {
  const f = new Map<string, string | kdbxweb.ProtectedValue>([
    ['Title', clean(c.title)], ['UserName', ''], ['Password', hidden('')], ['URL', ''], ['Notes', ''],
  ])
  const extra = (name: string, value: string) => { if (value) f.set(name, clean(value)) }
  let notes = c.notes
  if (c.type === 'login') {
    f.set('UserName', clean(c.username)).set('Password', hidden(c.password)).set('URL', clean(c.url))
    if (c.totp.trim()) {
      const uri = totpUri(c.totp, c.title, c.username)
      // Una clave ilegible se conserva tal cual para no perderla en silencio.
      f.set(uri ? 'otp' : t('Clave 2FA sin reconocer'), hidden(uri ?? c.totp))
    }
  } else if (c.type === 'apikey') {
    f.set('UserName', clean(c.variable)).set('Password', hidden(c.value))
    extra(t('Servicio'), c.service)
    extra(t('Entorno'), t(ENVIRONMENT[c.environment]))
  } else if (c.type === 'link') {
    f.set('URL', clean(c.url))
    notes = [c.description, c.notes].filter(Boolean).join('\n\n')
  } else if (c.type === 'recovery') {
    extra(t('Servicio'), c.service)
    const width = String(c.codes.length).length
    c.codes.forEach((x, i) => f.set(t(x.used ? 'Código {n} (usado)' : 'Código {n}', { n: String(i + 1).padStart(width, '0') }), hidden(x.code)))
  } else {
    notes = [c.body, c.notes].filter(Boolean).join('\n\n')
  }
  f.set('Notes', hidden(notes))
  entry.fields = f
  entry.icon = ICON[c.type]
  // KeePassXC separa etiquetas por estos signos.
  entry.tags = [...new Set([t(TYPE_TAG[c.type]), ...(c.favorite ? [t('Favorito')] : []), ...c.tags.map((t) => clean(t).replace(/[;,:]/g, ' ').trim()).filter(Boolean)])]
  const expires = c.type === 'apikey' && c.expiresAt !== ''
  entry.times.expires = expires
  if (expires) entry.times.expiryTime = new Date(`${c.expiresAt}T23:59:59`)
}

function stamp(entry: Entry, item: Item, modified: number) {
  entry.uuid = uuidOf(item.id)
  entry.times.creationTime = new Date(item.createdAt)
  entry.times.lastModTime = new Date(modified)
  entry.times.lastAccessTime = new Date(modified)
  entry.times.locationChanged = new Date(item.createdAt)
}

/** Convierte la bóveda en una base KDBX 4 cifrada, que se comprueba antes de devolverla. */
export async function toKdbx(data: VaultData, password: string, opts: { kdf?: KdfParams; derive?: DeriveBytes; t?: Translate } = {}): Promise<Uint8Array> {
  const kdf = opts.kdf ?? KDBX_KDF
  const t = opts.t ?? translator('es')
  const derive: DeriveBytes = opts.derive ?? (async (b, s, k) => deriveForKdbx(b, s, k))
  CryptoEngine.setArgon2Impl(async (key, salt, memory, iterations, length, parallelism, type) => {
    if (parallelism !== 1 || length !== 32 || type !== CryptoEngine.Argon2TypeArgon2id) {
      throw new VaultError('invalid', 'Parámetros de exportación no admitidos.')
    }
    const out = await derive(new Uint8Array(key), new Uint8Array(salt), { alg: 'argon2id13', memBytes: memory * 1024, ops: iterations })
    return new Uint8Array(out).buffer
  })

  const db = Kdbx.create(new Credentials(ProtectedValue.fromString(password)), 'Bóveda')
  db.setKdf(Consts.KdfId.Argon2id)
  const { UInt32, UInt64 } = VarDictionary.ValueType
  const p = db.header.kdfParameters!
  p.set('M', UInt64, Int64.from(kdf.memBytes))
  p.set('I', UInt64, Int64.from(kdf.ops))
  p.set('P', UInt32, 1)
  db.meta.historyMaxItems = 20

  const root = db.getDefaultGroup()
  const groups = new Map(data.projects.map((project) => {
    const group = db.createGroup(root, clean(project.name))
    group.uuid = uuidOf(project.id)
    group.notes = clean(project.description)
    return [project.id, group]
  }))
  for (const item of data.items) {
    const entry = db.createEntry(groups.get(item.projectId ?? '') ?? root)
    // El historial de KeePass va de lo más antiguo a lo más reciente.
    for (const old of [...item.history].reverse()) {
      fill(entry, old.content, t)
      stamp(entry, item, old.savedAt)
      entry.pushHistory()
    }
    fill(entry, item as ItemContent, t)
    stamp(entry, item, item.updatedAt)
  }

  const bytes = await db.save()
  const back = await Kdbx.load(bytes, new Credentials(ProtectedValue.fromString(password)))
  if ([...back.getDefaultGroup().allEntries()].length !== data.items.length) {
    throw new VaultError('damaged', 'La exportación no se pudo comprobar y no se ha guardado.')
  }
  return new Uint8Array(bytes)
}
