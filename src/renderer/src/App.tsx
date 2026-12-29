import { useCallback, useEffect, useRef, useState } from 'react'
import type { Status } from '../../shared/api'
import { Gate, RecoveryKey } from './Gate'
import { Workspace } from './Workspace'
import { api, messageOf, onEvent } from './api'
import { type Language, setLocale } from './i18n'
import { LanguageContext, Toast } from './ui'

export function App() {
  const [status, setStatus] = useState<Status | null>(null)
  // Se muestra aunque la bóveda se bloquee: es la única vez que aparece.
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null)
  const [language, setLanguage] = useState<Language | null>(null)
  const timer = useRef(0)

  const refresh = useCallback(() => void api.status().then(setStatus), [])
  const notify = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    clearTimeout(timer.current)
    setToast({ text, kind })
    timer.current = window.setTimeout(() => setToast(null), kind === 'error' ? 7000 : 2500)
  }, [])

  // El proceso principal decide el idioma: también traduce sus errores y diálogos.
  const loadLanguage = useCallback(async () => {
    const s = await api.settings()
    setLocale(s.locale)
    setLanguage(s.language)
  }, [])
  const changeLanguage = useCallback((l: Language) => {
    void api.saveSettings({ language: l }).then(loadLanguage).catch((e) => notify(messageOf(e), 'error'))
  }, [loadLanguage, notify])
  useEffect(() => void loadLanguage(), [loadLanguage])

  useEffect(() => {
    refresh()
    return onEvent((e) => { if (e !== 'changed') refresh() })
  }, [refresh])

  useEffect(() => {
    let last = 0
    const active = () => {
      if (Date.now() - last < 5000) return
      last = Date.now()
      void api.activity()
    }
    const kinds = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const
    kinds.forEach((k) => window.addEventListener(k, active, { passive: true }))
    return () => kinds.forEach((k) => window.removeEventListener(k, active))
  }, [])

  if (!status || !language) return null
  return (
    <LanguageContext.Provider value={{ language, change: changeLanguage }}>
    <Toast.Provider value={notify}>
      {recoveryKey ? <RecoveryKey value={recoveryKey} onDone={() => { setRecoveryKey(null); refresh() }} />
        : status.phase === 'open' ? <Workspace sync={status.sync} onRecoveryKey={setRecoveryKey} />
        : <Gate key={status.phase} exists={status.phase === 'locked'} onOpen={refresh} onRecoveryKey={setRecoveryKey} />}
      <div className="toast-area" role="status">{toast && <p className={`toast ${toast.kind}`}>{toast.text}</p>}</div>
    </Toast.Provider>
    </LanguageContext.Provider>
  )
}
