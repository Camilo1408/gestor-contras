import { type Item, type Project, type VaultData, canonical, contentOf, mergeHistory } from './model'

interface Stamped { id: string; updatedAt: number }

/** El más reciente gana; en empate decide el contenido, para que ambos equipos elijan lo mismo. */
function newerFirst<T extends Stamped>(a: T, b: T): [T, T] {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? [a, b] : [b, a]
  return canonical(a) >= canonical(b) ? [a, b] : [b, a]
}

function mergeItem(a: Item, b: Item): Item {
  const [win, lose] = newerFirst(a, b)
  const [current, other] = [contentOf(win), contentOf(lose)]
  const lost = canonical(current) === canonical(other) ? [] : [{ savedAt: lose.updatedAt, content: other }]
  return { ...win, createdAt: Math.min(a.createdAt, b.createdAt), history: mergeHistory(win.history, lose.history, lost) }
}

function mergeProject(a: Project, b: Project): Project {
  return { ...newerFirst(a, b)[0], createdAt: Math.min(a.createdAt, b.createdAt) }
}

function mergeList<T extends Stamped>(a: T[], b: T[], join: (x: T, y: T) => T, deleted: Map<string, number>): T[] {
  const out = new Map(a.map((x) => [x.id, x]))
  for (const y of b) {
    const x = out.get(y.id)
    out.set(y.id, x ? join(x, y) : y)
  }
  return [...out.values()]
    // Un cambio posterior al borrado conserva el elemento.
    .filter((x) => x.updatedAt > (deleted.get(x.id) ?? -1))
    .sort((x, y) => (x.id < y.id ? -1 : 1))
}

/** Combina dos copias de la misma bóveda. Da el mismo resultado en cualquier orden. */
export function mergeVaults(a: VaultData, b: VaultData): VaultData {
  const deleted = new Map<string, number>()
  for (const t of [...a.tombstones, ...b.tombstones]) {
    deleted.set(t.id, Math.max(deleted.get(t.id) ?? 0, t.deletedAt))
  }
  return {
    schema: 1,
    items: mergeList(a.items, b.items, mergeItem, deleted),
    projects: mergeList(a.projects, b.projects, mergeProject, deleted),
    tombstones: [...deleted].map(([id, deletedAt]) => ({ id, deletedAt })).sort((x, y) => (x.id < y.id ? -1 : 1)),
  }
}

const sorted = (d: VaultData): VaultData => mergeVaults(d, d)
export const sameVault = (a: VaultData, b: VaultData) => canonical(sorted(a)) === canonical(sorted(b))
