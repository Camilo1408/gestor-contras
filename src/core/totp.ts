import { Secret, TOTP, URI } from 'otpauth'
import { VaultError } from './errors'

function parse(input: string): TOTP {
  try {
    const value = input.trim()
    if (/^otpauth:/i.test(value)) {
      const otp = URI.parse(value)
      if (otp instanceof TOTP) return otp
    } else {
      const secret = Secret.fromBase32(value.replace(/[\s-]/g, ''))
      if (secret.bytes.length > 0) return new TOTP({ secret, digits: 6, period: 30 })
    }
  } catch { /* se informa abajo sin incluir el secreto */ }
  throw new VaultError('invalid', 'La clave 2FA no es válida. Pega la clave de texto o el enlace otpauth://.')
}

export const validateTotp = (input: string) => { parse(input) }

/** Enlace otpauth:// normalizado, o null si la clave guardada no es válida. */
export function totpUri(input: string, title: string, account: string): string | null {
  try {
    const { secret, algorithm, digits, period } = parse(input)
    return new TOTP({ secret, algorithm, digits, period, issuer: title.replaceAll(':', ' '), label: account || title }).toString()
  } catch {
    return null
  }
}

export function totpCode(input: string, now = Date.now()) {
  const otp = parse(input)
  const period = otp.period * 1000
  return { code: otp.generate({ timestamp: now }), expiresAt: (Math.floor(now / period) + 1) * period }
}
