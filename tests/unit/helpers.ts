import type { Item } from '../../src/core/model'
import type { KdfParams, KdfLimits } from '../../src/core/crypto'

/** Parámetros ligeros: solo para pruebas de lógica. */
export const TEST_KDF: KdfParams = { alg: 'argon2id13', memBytes: 1024 * 1024, ops: 1 }
export const TEST_LIMITS: KdfLimits = { minMem: 8192, maxMem: 2 ** 30, minOps: 1, maxOps: 10 }

export function login(over: Partial<Extract<Item, { type: 'login' }>> = {}): Extract<Item, { type: 'login' }> {
  return {
    id: crypto.randomUUID(), type: 'login', title: 'Ejemplo', projectId: null, tags: [], favorite: false, notes: '',
    username: 'ana', password: 'clave-falsa', url: 'https://ejemplo.test', totp: '',
    createdAt: 1000, updatedAt: 1000, history: [], ...over,
  }
}
