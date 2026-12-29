import { readFileSync } from 'node:fs'
import { z } from 'zod'
import type { Settings } from '../shared/api'
import { LANGUAGES } from '../shared/i18n'
import { atomicWrite } from './storage'

export const preferencesSchema = z.object({
  autoLockMinutes: z.number().int().min(1).max(60),
  clipboardSeconds: z.number().int().min(5).max(120),
  language: z.enum(LANGUAGES),
})
const schema = preferencesSchema.extend({ vaultPath: z.string().min(1), cloudFolder: z.string().min(1).nullable() })

/** Ajustes sin secretos, en la carpeta de datos de la app. */
export class Config {
  value: Settings
  constructor(private readonly path: string, defaultVault: string) {
    this.value = { vaultPath: defaultVault, cloudFolder: null, autoLockMinutes: 5, clipboardSeconds: 30, language: 'auto' }
    try {
      this.value = schema.parse({ ...this.value, ...JSON.parse(readFileSync(path, 'utf8')) })
    } catch { /* primera vez o archivo ilegible: valores por defecto */ }
  }

  async update(change: Partial<Settings>) {
    const next = schema.parse({ ...this.value, ...change })
    await atomicWrite(this.path, JSON.stringify(next, null, 2), () => {})
    this.value = next
  }
}
