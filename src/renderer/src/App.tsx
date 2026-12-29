import { useCallback, useEffect, useRef, useState } from 'react'
import type { Status } from '../../shared/api'
import { Gate, RecoveryKey } from './Gate'
import { Workspace } from './Workspace'
import { api, onEvent } from './api'
import { Toast } from './ui'

export function App() {
  const [status, setStatus] = useState<Status | null>(null)
  // Se muestra aunque la bóveda se bloquee: es la única vez que aparece.
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null)
  const timer = useRef(0)

  const refresh = useCallback(() => void api.status().then(setStatus), [])
  const notify = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    clearTimeout(timer.current)
    setToast({ text, kind })
    timer.current = window.setTimeout(() => setToast(null), kind === 'error' ? 7000 : 2500)
  }, [])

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

  if (!status) return null
  return (
    <Toast.Provider value={notify}>
      {recoveryKey ? <RecoveryKey value={recoveryKey} onDone={() => { setRecoveryKey(null); refresh() }} />
        : status.phase === 'open' ? <Workspace sync={status.sync} onRecoveryKey={setRecoveryKey} />
        : <Gate key={status.phase} exists={status.phase === 'locked'} onOpen={refresh} onRecoveryKey={setRecoveryKey} />}
      <div className="toast-area" role="status">{toast && <p className={`toast ${toast.kind}`}>{toast.text}</p>}</div>
    </Toast.Provider>
  )
}
