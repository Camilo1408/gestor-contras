import Papa from 'papaparse'
import { VaultError } from './errors'
import type { Item, ItemContent } from './model'

type Login = Extract<ItemContent, { type: 'login' }>
export interface ImportRow { login: Login; duplicate: boolean }

// Nombres de columna de Chrome/Edge, Firefox, Bitwarden, 1Password, LastPass y KeePass.
const COLUMNS = {
  title: ['name', 'title', 'nombre', 'título', 'account'],
  url: ['url', 'login_uri', 'website', 'web site', 'sitio web'],
  username: ['username', 'login_username', 'user name', 'login name', 'usuario', 'email'],
  password: ['password', 'login_password', 'contraseña'],
  notes: ['note', 'notes', 'extra', 'comments', 'notas'],
  totp: ['totp', 'login_totp', 'otpauth', 'otp'],
}

export function hostOf(url: string): string {
  try {
    return new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const identity = (l: { url: string; username: string; password: string }) =>
  JSON.stringify([hostOf(l.url) || l.url, l.username, l.password])

export function parseCsv(text: string, existing: Item[], untitled = 'Sin título'): { rows: ImportRow[]; skipped: number } {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ''), {
    header: true, skipEmptyLines: 'greedy', transformHeader: (h) => h.trim().toLowerCase(),
  })
  const fields = parsed.meta.fields ?? []
  const column = (names: string[]) => names.find((n) => fields.includes(n))
  const passwordColumn = column(COLUMNS.password)
  if (!passwordColumn) throw new VaultError('invalid', 'El archivo no tiene una columna de contraseñas reconocible.')

  const seen = new Set(existing.filter((i) => i.type === 'login').map(identity))
  const rows: ImportRow[] = []
  let skipped = 0
  for (const record of parsed.data) {
    const get = (names: string[]) => { const c = column(names); return (c && record[c]) || '' }
    const password = record[passwordColumn] ?? ''
    const url = get(COLUMNS.url), username = get(COLUMNS.username)
    if (!password) { skipped++; continue }
    const login: Login = {
      type: 'login', title: (get(COLUMNS.title).trim() || hostOf(url) || username || untitled).slice(0, 300),
      url, username, password, totp: get(COLUMNS.totp), notes: get(COLUMNS.notes),
      projectId: null, tags: [], favorite: false,
    }
    const key = identity(login)
    rows.push({ login, duplicate: seen.has(key) })
    seen.add(key)
  }
  return { rows, skipped }
}
