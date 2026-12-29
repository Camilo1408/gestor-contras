import { z } from 'zod'

const text = (max = 10_000) => z.string().max(max)
const id = z.uuid()
const time = z.number().int().nonnegative()

const common = {
  title: text(300).trim().min(1, 'Escribe un título'),
  projectId: id.nullable(),
  tags: z.array(text(60)).max(50),
  favorite: z.boolean(),
  notes: text(100_000),
}

const loginFields = { type: z.literal('login'), username: text(), password: text(), url: text(), totp: text() }
const apiKeyFields = {
  type: z.literal('apikey'), variable: text(), value: text(100_000), service: text(),
  environment: z.enum(['production', 'staging', 'development']),
  /** Fecha AAAA-MM-DD o vacío. */
  expiresAt: z.union([z.literal(''), z.iso.date()]),
}
const linkFields = { type: z.literal('link'), url: text(), description: text() }
const recoveryFields = {
  type: z.literal('recovery'), service: text(),
  codes: z.array(z.object({ code: text(500), used: z.boolean() })).max(500),
}
const noteFields = { type: z.literal('note'), body: text(1_000_000) }

/** Lo que edita la persona: sin identificador ni fechas. */
export const contentSchema = z.discriminatedUnion('type', [
  z.object({ ...common, ...loginFields }),
  z.object({ ...common, ...apiKeyFields }),
  z.object({ ...common, ...linkFields }),
  z.object({ ...common, ...recoveryFields }),
  z.object({ ...common, ...noteFields }),
])
export type ItemContent = z.infer<typeof contentSchema>
export type ItemType = ItemContent['type']

const versionSchema = z.object({ savedAt: time, content: contentSchema })
export type ItemVersion = z.infer<typeof versionSchema>

const meta = { id, createdAt: time, updatedAt: time, history: z.array(versionSchema) }
export const itemSchema = z.discriminatedUnion('type', [
  z.object({ ...common, ...loginFields, ...meta }),
  z.object({ ...common, ...apiKeyFields, ...meta }),
  z.object({ ...common, ...linkFields, ...meta }),
  z.object({ ...common, ...recoveryFields, ...meta }),
  z.object({ ...common, ...noteFields, ...meta }),
])
export type Item = z.infer<typeof itemSchema>

export const projectContentSchema = z.object({ name: text(200).trim().min(1, 'Escribe un nombre'), description: text() })
export const projectSchema = projectContentSchema.extend({ id, createdAt: time, updatedAt: time })
export type Project = z.infer<typeof projectSchema>

export const vaultSchema = z.object({
  schema: z.literal(1),
  items: z.array(itemSchema),
  projects: z.array(projectSchema),
  tombstones: z.array(z.object({ id, deletedAt: time })),
})
export type VaultData = z.infer<typeof vaultSchema>

export const HISTORY_LIMIT = 20

export const emptyVault = (): VaultData => ({ schema: 1, items: [], projects: [], tombstones: [] })

export function contentOf(item: Item): ItemContent {
  const { id: _i, createdAt: _c, updatedAt: _u, history: _h, ...content } = item
  return content as ItemContent
}

/** JSON con claves ordenadas, para comparar por contenido. */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v)
}

/** Une, ordena de más reciente a más antigua y recorta versiones, sin repetir. */
export function mergeHistory(...lists: ItemVersion[][]): ItemVersion[] {
  const seen = new Map(lists.flat().map((v) => [canonical(v), v]))
  return [...seen.entries()]
    .sort(([ka, a], [kb, b]) => b.savedAt - a.savedAt || (ka < kb ? 1 : -1))
    .slice(0, HISTORY_LIMIT)
    .map(([, v]) => v)
}
