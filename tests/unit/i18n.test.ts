import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { VaultError } from '../../src/core/errors'
import { parseCsv } from '../../src/core/csv-import'
import { en } from '../../src/shared/i18n/en'
import { isKey, resolveLocale, translate } from '../../src/shared/i18n'

const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort()

describe('idiomas', () => {
  it('cada traducción existe y conserva los datos variables', () => {
    for (const [es, text] of Object.entries(en)) {
      expect(text.trim(), es).not.toBe('')
      expect(holes(text), es).toEqual(holes(es))
    }
  })
  it('no quedan traducciones sin usar', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true, recursive: true })
      .filter((f) => f.isFile() && /\.tsx?$/.test(f.name) && f.name !== 'en.ts').map((f) => join(f.parentPath, f.name))
    const code = files('src').map((f) => readFileSync(f, 'utf8')).join('\n')
    expect(Object.keys(en).filter((k) => !code.includes(`'${k}'`))).toEqual([])
  })
  it('elige el idioma según la preferencia y el sistema', () => {
    expect(resolveLocale('auto', 'es-CO')).toBe('es')
    expect(resolveLocale('auto', 'es')).toBe('es')
    expect(resolveLocale('auto', 'en-GB')).toBe('en')
    expect(resolveLocale('auto', 'fr-FR')).toBe('en')
    expect(resolveLocale('auto', 'est')).toBe('en')
    expect(resolveLocale('es', 'en-US')).toBe('es')
    expect(resolveLocale('en', 'es-CO')).toBe('en')
  })
  it('rellena los datos sin interpretarlos', () => {
    expect(translate('en', 'Nada coincide con «{query}».', { query: '{n} $& x' })).toBe('Nothing matches “{n} $& x”.')
    expect(translate('es', 'Usa al menos {n} caracteres.', { n: 14 })).toBe('Usa al menos 14 caracteres.')
  })
  it('los errores conservan su clave para poder traducirse', () => {
    const e = new VaultError('weak-password', 'Usa al menos {n} caracteres.', { n: 14 })
    expect(e.message).toBe('Usa al menos 14 caracteres.')
    expect(translate('en', e.key, e.params)).toBe('Use at least 14 characters.')
    expect(isKey('toString')).toBe(false)
  })
  it('el título de lo importado sin nombre sigue el idioma', () => {
    expect(parseCsv('name,url,username,password\n,,,x', [], 'Untitled').rows[0]!.login.title).toBe('Untitled')
  })
})
