import { expect, it } from 'vitest'
import { mergeVaults } from '../../src/core/merge'
import { type Item, type VaultData, canonical, emptyVault } from '../../src/core/model'
import { login } from './helpers'

const vault = (items: Item[], over: Partial<VaultData> = {}): VaultData => ({ ...emptyVault(), items, ...over })
const both = (a: VaultData, b: VaultData) => {
  const r = mergeVaults(a, b)
  expect(canonical(mergeVaults(b, a))).toBe(canonical(r))
  expect(canonical(mergeVaults(r, a))).toBe(canonical(r))
  expect(canonical(mergeVaults(r, b))).toBe(canonical(r))
  return r
}

it('une elementos creados en cada equipo', () => {
  expect(both(vault([login()]), vault([login()])).items).toHaveLength(2)
})

it('gana el cambio más reciente y conserva la otra versión en el historial', () => {
  const base = login()
  const a = { ...base, password: 'de A', updatedAt: 2000 }
  const b = { ...base, password: 'de B', updatedAt: 3000 }
  const [item] = both(vault([a]), vault([b])).items
  expect(item).toMatchObject({ password: 'de B' })
  expect(item!.history.map((h) => (h.content as any).password)).toEqual(['de A'])
})

it('un empate se decide igual en ambos equipos', () => {
  const base = login()
  const r = both(vault([{ ...base, password: 'x', updatedAt: 5 }]), vault([{ ...base, password: 'y', updatedAt: 5 }]))
  expect(r.items[0]!.history).toHaveLength(1)
})

it('un borrado no reaparece desde una copia antigua', () => {
  const item = login()
  const r = both(vault([], { tombstones: [{ id: item.id, deletedAt: 2000 }] }), vault([item]))
  expect(r.items).toEqual([])
})

it('una edición posterior al borrado conserva el elemento', () => {
  const item = login({ updatedAt: 3000 })
  const r = both(vault([], { tombstones: [{ id: item.id, deletedAt: 2000 }] }), vault([item]))
  expect(r.items).toHaveLength(1)
})
