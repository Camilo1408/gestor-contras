import { type Key, type Locale, type Translate, translate } from '../../shared/i18n'

export { LANGUAGES } from '../../shared/i18n'
export type { Key, Language } from '../../shared/i18n'

let current: Locale = 'es'
export const locale = () => current
export function setLocale(next: Locale) {
  current = next
  document.documentElement.lang = next
}
export const t: Translate = (key, params) => translate(current, key, params)
/** Elige singular o plural según las reglas del idioma. */
export const tn = (n: number, one: Key, many: Key) => t(new Intl.PluralRules(current).select(n) === 'one' ? one : many, { n })
