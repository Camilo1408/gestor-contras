import { type ReactNode, useState } from 'react'
import { api, messageOf } from './api'
import { Field, PasswordInput, submit, useToast } from './ui'

type Mode = 'main' | 'recover' | 'adopt'

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="gate">
      <div className="gate-mark" aria-hidden="true"><span /><span /><span /></div>
      <section>
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  )
}

export function RecoveryKey({ value, onDone }: { value: string; onDone: () => void }) {
  const toast = useToast()
  const [saved, setSaved] = useState(false)
  return (
    <Shell title="Guarda tu clave de recuperación">
      <p>Es la única forma de entrar si olvidas la contraseña maestra. No se volverá a mostrar.</p>
      <p className="recovery-key" data-testid="recovery-key">{value}</p>
      <p>Imprímela o escríbela y guárdala lejos de este equipo. Quien la tenga, junto con el archivo de la bóveda, podrá abrirla.</p>
      <div className="row no-print">
        <button type="button" onClick={() => window.print()}>Imprimir</button>
        <button type="button" className="quiet" onClick={() => void api.copyText(value).then(() => toast('Clave copiada'), (e) => toast(messageOf(e), 'error'))}>Copiar</button>
      </div>
      <label className="check no-print"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />Ya la guardé en un lugar seguro</label>
      <button type="button" className="primary no-print" disabled={!saved} onClick={onDone}>Continuar</button>
    </Shell>
  )
}

export function NewPassword({ value, repeat, setValue, setRepeat, label = 'Contraseña maestra' }: {
  value: string; repeat: string; setValue: (v: string) => void; setRepeat: (v: string) => void; label?: string
}) {
  const [phrase, setPhrase] = useState('')
  return (
    <>
      <Field label={label} hint="Al menos 14 caracteres. Una frase larga es más fácil de recordar que una clave corta.">
        {(id) => <PasswordInput id={id} value={value} onChange={setValue} required />}
      </Field>
      <div className="suggest">
        <button type="button" className="link" onClick={() => void api.generate({ mode: 'phrase', words: 5 }).then(setPhrase)}>Sugerir una frase</button>
        {phrase && <><code data-testid="phrase">{phrase}</code><span className="hint">Anótala y escríbela tú en los dos campos.</span></>}
      </div>
      <Field label="Repítela">{(id) => <PasswordInput id={id} value={repeat} onChange={setRepeat} required />}</Field>
    </>
  )
}

export function Gate({ exists, onOpen, onRecoveryKey }: { exists: boolean; onOpen: () => void; onRecoveryKey: (key: string) => void }) {
  const [mode, setMode] = useState<Mode>('main')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [key, setKey] = useState('')
  const [file, setFile] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const go = (next: Mode) => { setMode(next); setPassword(''); setRepeat(''); setKey(''); setFile(null); setError('') }
  const attempt = async (fn: () => Promise<void>) => {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(messageOf(e)); setBusy(false) }
  }
  const matches = () => { if (password !== repeat) throw new Error('Las dos contraseñas no coinciden.') }
  const problem = error && <p className="error" role="alert">{error}</p>
  const back = <button type="button" className="link" onClick={() => go('main')}>Volver</button>

  if (mode === 'recover') {
    return (
      <Shell title="Recuperar el acceso">
        <form onSubmit={submit(() => void attempt(async () => { matches(); onRecoveryKey((await api.recover(key, password)).recoveryKey) }))}>
          <Field label="Clave de recuperación">{(id) => <textarea id={id} className="secret-input" rows={3} value={key} onChange={(e) => setKey(e.target.value)} required autoFocus spellCheck={false} />}</Field>
          <NewPassword label="Contraseña maestra nueva" value={password} repeat={repeat} setValue={setPassword} setRepeat={setRepeat} />
          {problem}
          <button className="primary" disabled={busy}>{busy ? 'Recuperando…' : 'Recuperar y abrir'}</button>
        </form>
        {back}
      </Shell>
    )
  }

  if (mode === 'adopt') {
    return (
      <Shell title={exists ? 'Restaurar una copia' : 'Abrir una bóveda existente'}>
        <p>{exists
          ? 'La copia elegida reemplazará a la bóveda actual, que se guardará antes en la carpeta «copias».'
          : 'Elige el archivo «boveda.vault» de tu carpeta en la nube o de una copia de seguridad.'}</p>
        <button type="button" onClick={() => void attempt(async () => { setFile(await api.pickVault() ?? file); setBusy(false) })}>Elegir archivo</button>
        {file && (
          <form onSubmit={submit(() => void attempt(async () => { await api.adopt(password); onOpen() }))}>
            <p className="path">{file}</p>
            <Field label="Contraseña maestra de ese archivo">{(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoFocus required />}</Field>
            <button className="primary" disabled={busy}>{busy ? 'Abriendo…' : 'Abrir'}</button>
          </form>
        )}
        {problem}
        {back}
      </Shell>
    )
  }

  if (!exists) {
    return (
      <Shell title="Crea tu bóveda">
        <p>Todo se cifra en este equipo. Nadie puede ver ni restablecer tu contraseña maestra.</p>
        <form onSubmit={submit(() => void attempt(async () => { matches(); onRecoveryKey((await api.create(password)).recoveryKey) }))}>
          <NewPassword value={password} repeat={repeat} setValue={setPassword} setRepeat={setRepeat} />
          {problem}
          <button className="primary" disabled={busy}>{busy ? 'Creando…' : 'Crear bóveda'}</button>
        </form>
        <button type="button" className="link" onClick={() => go('adopt')}>Ya tengo una bóveda</button>
      </Shell>
    )
  }

  return (
    <Shell title="Bóveda cerrada">
      <form onSubmit={submit(() => void attempt(async () => { await api.unlock(password); onOpen() }))}>
        <Field label="Contraseña maestra">{(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoFocus required />}</Field>
        {problem}
        <button className="primary" disabled={busy}>{busy ? 'Abriendo…' : 'Abrir'}</button>
      </form>
      <div className="row">
        <button type="button" className="link" onClick={() => go('recover')}>Olvidé la contraseña</button>
        <button type="button" className="link" onClick={() => go('adopt')}>Restaurar una copia</button>
      </div>
    </Shell>
  )
}
