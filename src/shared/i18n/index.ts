import { en } from './en'

/** Cada texto se identifica por su versión en español. Un idioma nuevo es otro `Record<Key, string>`. */
export type Key = keyof typeof en
export type Params = Record<string, string | number>
export type Translate = (key: Key, params?: Params) => string

const DICTIONARIES = { es: null, en } satisfies Record<string, Record<Key, string> | null>
export type Locale = keyof typeof DICTIONARIES
export const LANGUAGES = ['auto', 'es', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

/** En automático: español si el sistema está en español; inglés en los demás casos. */
export const resolveLocale = (language: Language, system: string): Locale =>
  language !== 'auto' ? language : /^es(-|_|$)/i.test(system) ? 'es' : 'en'

export function translate(locale: Locale, key: Key, params: Params = {}): string {
  const text: string = DICTIONARIES[locale]?.[key] ?? key
  return text.replace(/\{(\w+)\}/g, (all, name: string) => String(params[name] ?? all))
}
export const translator = (locale: Locale): Translate => (key, params) => translate(locale, key, params)
export const isKey = (text: string): text is Key => Object.hasOwn(en, text)
