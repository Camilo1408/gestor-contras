import type { Item } from './model'

export interface Audit {
  weak: string[]
  /** Grupos de elementos que comparten la misma contraseña. */
  reused: string[][]
  expiring: { id: string; days: number }[]
}

const COMMON = /pass(word)?|contrase|clave|qwert|asdf|admin|1234|abc123|iloveyou|teamo|welcome|hola/i

export function isWeak(password: string): boolean {
  if (password.length < 10) return true
  // Una palabra seguida de un número, como «Verano2024!», es de lo primero que se prueba.
  if (password.length < 16 && /^\p{L}+\d{1,4}[^\p{L}\d]?$/u.test(password)) return true
  let pool = 0
  if (/[a-zñ]/.test(password)) pool += 26
  if (/[A-ZÑ]/.test(password)) pool += 26
  if (/\d/.test(password)) pool += 10
  if (/[^A-Za-zñÑ\d]/.test(password)) pool += 20
  const effective = Math.min(password.length, new Set(password).size * 2)
  const bits = effective * Math.log2(pool)
  return bits < (COMMON.test(password) ? 90 : 55)
}

export function audit(items: Item[], now = Date.now()): Audit {
  const groups = new Map<string, string[]>()
  const weak: string[] = []
  const expiring: Audit['expiring'] = []
  const today = new Date(now)
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  for (const item of items) {
    if (item.type === 'login' && item.password) {
      if (isWeak(item.password)) weak.push(item.id)
      groups.set(item.password, [...(groups.get(item.password) ?? []), item.id])
    }
    if (item.type === 'apikey' && item.expiresAt) {
      const days = Math.round((Date.parse(`${item.expiresAt}T00:00:00Z`) - start) / 86_400_000)
      if (days <= 30) expiring.push({ id: item.id, days })
    }
  }
  return {
    weak,
    reused: [...groups.values()].filter((g) => g.length > 1),
    expiring: expiring.sort((a, b) => a.days - b.days),
  }
}
