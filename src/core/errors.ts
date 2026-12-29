export type ErrorCode =
  | 'wrong-password' | 'bad-recovery-key' | 'damaged' | 'other-vault' | 'weak-password'
  | 'locked' | 'exists' | 'not-found' | 'invalid' | 'io' | 'cancelled'

/** Error con un mensaje que se puede mostrar. Nunca debe incluir secretos. */
export class VaultError extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message)
    this.name = 'VaultError'
  }
}
