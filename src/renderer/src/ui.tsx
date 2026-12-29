import { type FormEvent, type ReactNode, createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import type { ItemType } from '../../core/model'
import { messageOf } from './api'
import { type Key, type Language, LANGUAGES, locale, t } from './i18n'

export const TYPES: Record<ItemType, { one: Key; many: Key; path: string }> = {
  login: { one: 'Acceso', many: 'Accesos', path: 'M8 8.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.5 14c.4-3 2.6-4.5 5.5-4.500s5.1 1.5 5.5 4.5' },
  apikey: { one: 'API key', many: 'API keys', path: 'M5 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM7.2 8.8 13.5 2.500M10.5 5.500l2 2' },
  link: { one: 'Enlace', many: 'Enlaces', path: 'M6.5 9.500l4-4M7 4.500l1.5-1.500a3.2 3.2 0 0 1 4.5 4.500L11.5 9M9 11.5 7.5 13A3.2 3.2 0 0 1 3 8.500L4.5 7' },
  recovery: { one: 'Códigos', many: 'Códigos de recuperación', path: 'M2.5 4h2M2.5 8h2M2.5 12h2M7 4h6.500M7 8h6.500M7 12h4' },
  note: { one: 'Nota', many: 'Notas', path: 'M3.5 2.500h6l3 3v8h-9zM9.5 2.500v3h3M5.5 8.500h5M5.5 11h3' },
}

export const TypeIcon = ({ type }: { type: ItemType }) => (
  <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d={TYPES[type].path} /></svg>
)

export const ENVIRONMENTS = { production: 'Producción', staging: 'Pruebas', development: 'Desarrollo' } as const

export const formatDate = (t: number) =>
  new Date(t).toLocaleString(locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

type Notify = (text: string, kind?: 'ok' | 'error') => void
export const Toast = createContext<Notify>(() => {})
export const useToast = () => useContext(Toast)

/** Idioma elegido y función para cambiarlo sin perder lo que haya en pantalla. */
export const LanguageContext = createContext<{ language: Language; change: (l: Language) => void }>({ language: 'auto', change: () => {} })
/** Cada idioma aparece con su propio nombre, para poder encontrarlo aunque no se entienda el actual. */
const OWN_NAME = { es: 'Español', en: 'English' }

export function LanguageSelect() {
  const { language, change } = useContext(LanguageContext)
  return (
    <Field label={t('Idioma')}>{(id) => (
      <select id={id} data-testid="language" value={language} onChange={(e) => change(e.target.value as Language)}>
        {LANGUAGES.map((l) => <option key={l} value={l}>{l === 'auto' ? t('Automático (idioma de Windows)') : OWN_NAME[l]}</option>)}
      </select>
    )}</Field>
  )
}

/** Ejecuta una acción y muestra su error, si lo hay. */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const run = async (fn: () => Promise<unknown>, done?: Key) => {
    setBusy(true)
    try {
      await fn()
      if (done) toast(t(done))
    } catch (e) {
      toast(messageOf(e), 'error')
    } finally {
      if (alive.current) setBusy(false)
    }
  }
  return { busy, run }
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

export function PasswordInput({ id, value, onChange, autoFocus, required }: {
  id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; required?: boolean
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="with-button">
      <input id={id} type={shown ? 'text' : 'password'} className="secret-input" value={value} autoFocus={autoFocus} required={required}
        autoComplete="off" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="quiet" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? t('Ocultar') : t('Ver')}</button>
    </div>
  )
}

/** Botón que pide un segundo clic antes de una acción que no se puede deshacer. */
export function ConfirmButton({ children, confirm, onConfirm }: { children: ReactNode; confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  if (!armed) return <button type="button" className="quiet danger" onClick={() => setArmed(true)}>{children}</button>
  return (
    <span className="confirm">
      <button type="button" className="danger-solid" onClick={() => { setArmed(false); onConfirm() }}>{confirm}</button>
      <button type="button" className="quiet" autoFocus onClick={() => setArmed(false)}>{t('Cancelar')}</button>
    </span>
  )
}

/** Secreto en grupos de cuatro, con números y símbolos diferenciados. */
export function SecretText({ value }: { value: string }) {
  if (value.length > 80 || /\s/.test(value)) return <pre className="secret long">{value}</pre>
  const chars = [...value]
  const groups = Array.from({ length: Math.ceil(chars.length / 4) }, (_, i) => chars.slice(i * 4, i * 4 + 4))
  return (
    <code className="secret" aria-label={value}>
      {groups.map((g, i) => (
        <span className="group" key={i}>
          {g.map((c, j) => <span key={j} className={/\d/.test(c) ? 'digit' : /\p{L}/u.test(c) ? undefined : 'symbol'}>{c}</span>)}
        </span>
      ))}
    </code>
  )
}

export const submit = (fn: () => void) => (e: FormEvent) => { e.preventDefault(); fn() }
