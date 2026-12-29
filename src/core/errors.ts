import { type Key, type Params, translate } from '../shared/i18n'

export type ErrorCode =
  | 'wrong-password' | 'bad-recovery-key' | 'damaged' | 'other-vault' | 'weak-password'
  | 'locked' | 'exists' | 'not-found' | 'invalid' | 'io' | 'cancelled'

/** Error con un mensaje que se puede mostrar. Nunca debe incluir secretos. */
export class VaultError extends Error {
  constructor(readonly code: ErrorCode, readonly key: Key, readonly params: Params = {}) {
    super(translate('es', key, params))
    this.name = 'VaultError'
  }
}
