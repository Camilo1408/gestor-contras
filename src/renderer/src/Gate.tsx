import { type ReactNode, useState } from 'react'
import { api, messageOf } from './api'
import { t } from './i18n'
import { Field, LanguageSelect, PasswordInput, submit, useToast } from './ui'

type Mode = 'main' | 'recover' | 'adopt'

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="gate">
      <div className="gate-mark" aria-hidden="true"><span /><span /><span /></div>
      <section>
        <h1>{title}</h1>
        {children}
        <div className="gate-language no-print"><LanguageSelect /></div>
      </section>
    </main>
  )
}

export function RecoveryKey({ value, onDone }: { value: string; onDone: () => void }) {
  const toast = useToast()
  const [saved, setSaved] = useState(false)
  return (
    <Shell title={t('Guarda tu clave de recuperación')}>
      <p>{t('Es la única forma de entrar si olvidas la contraseña maestra. No se volverá a mostrar.')}</p>
      <p className="recovery-key" data-testid="recovery-key">{value}</p>
      <p>{t('Imprímela o escríbela y guárdala lejos de este equipo. Quien la tenga, junto con el archivo de la bóveda, podrá abrirla.')}</p>
      <div className="row no-print">
        <button type="button" onClick={() => window.print()}>{t('Imprimir')}</button>
        <button type="button" className="quiet" onClick={() => void api.copyText(value).then(() => toast(t('Clave copiada')), (e) => toast(messageOf(e), 'error'))}>{t('Copiar')}</button>
      </div>
      <label className="check no-print"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />{t('Ya la guardé en un lugar seguro')}</label>
      <button type="button" className="primary no-print" disabled={!saved} onClick={onDone}>{t('Continuar')}</button>
    </Shell>
  )
}

export function NewPassword({ value, repeat, setValue, setRepeat, label = t('Contraseña maestra') }: {
  value: string; repeat: string; setValue: (v: string) => void; setRepeat: (v: string) => void; label?: string
}) {
  const [phrase, setPhrase] = useState('')
  return (
    <>
      <Field label={label} hint={t('Al menos 14 caracteres. Una frase larga es más fácil de recordar que una clave corta.')}>
        {(id) => <PasswordInput id={id} value={value} onChange={setValue} required />}
      </Field>
      <div className="suggest">
        <button type="button" className="link" onClick={() => void api.generate({ mode: 'phrase', words: 5 }).then(setPhrase)}>{t('Sugerir una frase')}</button>
        {phrase && <><code data-testid="phrase">{phrase}</code><span className="hint">{t('Anótala y escríbela tú en los dos campos.')}</span></>}
      </div>
      <Field label={t('Repítela')}>{(id) => <PasswordInput id={id} value={repeat} onChange={setRepeat} required />}</Field>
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
  const matches = () => { if (password !== repeat) throw new Error(t('Las dos contraseñas no coinciden.')) }
  const problem = error && <p className="error" role="alert">{error}</p>
  const back = <button type="button" className="link" onClick={() => go('main')}>{t('Volver')}</button>

  if (mode === 'recover') {
    return (
      <Shell title={t('Recuperar el acceso')}>
        <form onSubmit={submit(() => void attempt(async () => { matches(); onRecoveryKey((await api.recover(key, password)).recoveryKey) }))}>
          <Field label={t('Clave de recuperación')}>{(id) => <textarea id={id} className="secret-input" rows={3} value={key} onChange={(e) => setKey(e.target.value)} required autoFocus spellCheck={false} />}</Field>
          <NewPassword label={t('Contraseña maestra nueva')} value={password} repeat={repeat} setValue={setPassword} setRepeat={setRepeat} />
          {problem}
          <button className="primary" disabled={busy}>{busy ? t('Recuperando…') : t('Recuperar y abrir')}</button>
        </form>
        {back}
      </Shell>
    )
  }

  if (mode === 'adopt') {
    return (
      <Shell title={exists ? t('Restaurar una copia') : t('Abrir una bóveda existente')}>
        <p>{exists
          ? t('La copia elegida reemplazará a la bóveda actual, que se guardará antes en la carpeta «copias».')
          : t('Elige el archivo «boveda.vault» de tu carpeta en la nube o de una copia de seguridad.')}</p>
        <button type="button" onClick={() => void attempt(async () => { setFile(await api.pickVault() ?? file); setBusy(false) })}>{t('Elegir archivo')}</button>
        {file && (
          <form onSubmit={submit(() => void attempt(async () => { await api.adopt(password); onOpen() }))}>
            <p className="path">{file}</p>
            <Field label={t('Contraseña maestra de ese archivo')}>{(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoFocus required />}</Field>
            <button className="primary" disabled={busy}>{busy ? t('Abriendo…') : t('Abrir')}</button>
          </form>
        )}
        {problem}
        {back}
      </Shell>
    )
  }

  if (!exists) {
    return (
      <Shell title={t('Crea tu bóveda')}>
        <p>{t('Todo se cifra en este equipo. Nadie puede ver ni restablecer tu contraseña maestra.')}</p>
        <form onSubmit={submit(() => void attempt(async () => { matches(); onRecoveryKey((await api.create(password)).recoveryKey) }))}>
          <NewPassword value={password} repeat={repeat} setValue={setPassword} setRepeat={setRepeat} />
          {problem}
          <button className="primary" disabled={busy}>{busy ? t('Creando…') : t('Crear bóveda')}</button>
        </form>
        <button type="button" className="link" onClick={() => go('adopt')}>{t('Ya tengo una bóveda')}</button>
      </Shell>
    )
  }

  return (
    <Shell title={t('Bóveda cerrada')}>
      <form onSubmit={submit(() => void attempt(async () => { await api.unlock(password); onOpen() }))}>
        <Field label={t('Contraseña maestra')}>{(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoFocus required />}</Field>
        {problem}
        <button className="primary" disabled={busy}>{busy ? t('Abriendo…') : t('Abrir')}</button>
      </form>
      <div className="row">
        <button type="button" className="link" onClick={() => go('recover')}>{t('Olvidé la contraseña')}</button>
        <button type="button" className="link" onClick={() => go('adopt')}>{t('Restaurar una copia')}</button>
      </div>
    </Shell>
  )
}
