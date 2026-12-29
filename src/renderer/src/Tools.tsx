import { useCallback, useEffect, useState } from 'react'
import type { Audit } from '../../core/audit'
import type { GeneratorOptions } from '../../core/generator'
import type { Project } from '../../core/model'
import type { ImportPreview, ListEntry, Settings, SyncStatus } from '../../shared/api'
import { NewPassword } from './Gate'
import { api, messageOf } from './api'
import { type Key, t, tn } from './i18n'
import { Field, LanguageSelect, PasswordInput, SecretText, formatDate, submit, useAction, useToast } from './ui'

const Head = ({ title, children }: { title: string; children?: string }) => (
  <header className="pane-head"><h1>{title}</h1>{children && <p>{children}</p>}</header>
)

export function GeneratorView() {
  const toast = useToast()
  const { run } = useAction()
  const [phrase, setPhrase] = useState(false)
  const [length, setLength] = useState(20)
  const [words, setWords] = useState(5)
  const [sets, setSets] = useState({ upper: true, digits: true, symbols: true })
  const [value, setValue] = useState('')
  const make = useCallback(() => {
    const o: GeneratorOptions = phrase ? { mode: 'phrase', words } : { mode: 'password', length, ...sets }
    api.generate(o).then(setValue, (e) => toast(messageOf(e), 'error'))
  }, [phrase, words, length, sets, toast])
  useEffect(make, [make])
  const n = phrase ? words : length
  return (
    <section>
      <Head title={t('Generador')} />
      <div className="generated">{phrase ? <code className="secret phrase">{value}</code> : <SecretText value={value} />}</div>
      <div className="row">
        <button type="button" className="primary" onClick={() => void run(() => api.copyText(value), 'Copiado. Se borrará en unos segundos.')}>{t('Copiar')}</button>
        <button type="button" onClick={make}>{t('Generar otra')}</button>
      </div>
      <fieldset className="choices">
        <legend>{t('Tipo')}</legend>
        <label className="check"><input type="radio" checked={!phrase} onChange={() => setPhrase(false)} />{t('Caracteres')}</label>
        <label className="check"><input type="radio" checked={phrase} onChange={() => setPhrase(true)} />{t('Frase pronunciable')}</label>
      </fieldset>
      <Field label={phrase ? t('Palabras: {n}', { n }) : t('Longitud: {n}', { n })}>
        {(id) => <input id={id} type="range" min={phrase ? 4 : 8} max={phrase ? 10 : 64} value={n} onChange={(e) => (phrase ? setWords : setLength)(Number(e.target.value))} />}
      </Field>
      {!phrase && (
        <fieldset className="choices">
          <legend>{t('Incluir')}</legend>
          {([['upper', 'Mayúsculas'], ['digits', 'Números'], ['symbols', 'Símbolos']] as const).map(([k, label]) => (
            <label className="check" key={k}><input type="checkbox" checked={sets[k]} onChange={(e) => setSets({ ...sets, [k]: e.target.checked })} />{t(label)}</label>
          ))}
        </fieldset>
      )}
    </section>
  )
}

export function AuditView({ version, items, onOpen }: { version: number; items: ListEntry[]; onOpen: (id: string) => void }) {
  const toast = useToast()
  const [a, setA] = useState<Audit | null>(null)
  useEffect(() => { api.audit().then(setA, (e) => toast(messageOf(e), 'error')) }, [version, toast])
  if (!a) return null
  const byId = new Map(items.map((i) => [i.id, i]))
  const link = (id: string, extra?: string) => (
    <li key={id}><button type="button" className="link" onClick={() => onOpen(id)}>{byId.get(id)?.title ?? '—'}</button> <span className="hint">{extra ?? byId.get(id)?.subtitle}</span></li>
  )
  const when = (d: number) => (d < 0 ? tn(-d, 'venció hace {n} día', 'venció hace {n} días') : d === 0 ? t('vence hoy') : tn(d, 'vence en {n} día', 'vence en {n} días'))
  return (
    <section>
      <Head title={t('Revisión')}>{t('Se calcula en este equipo, sin consultar ningún servicio.')}</Head>
      {!a.weak.length && !a.reused.length && !a.expiring.length && <p>{t('No hay contraseñas débiles ni repetidas, ni claves por vencer.')}</p>}
      {a.expiring.length > 0 && <div className="block"><h2>{t('Claves por vencer')}</h2><ul>{a.expiring.map((e) => link(e.id, when(e.days)))}</ul></div>}
      {a.reused.length > 0 && (
        <div className="block"><h2>{t('Contraseñas repetidas')}</h2>
          {a.reused.map((g) => <ul className="reused" key={g[0]}>{g.map((id) => link(id))}</ul>)}
        </div>
      )}
      {a.weak.length > 0 && <div className="block"><h2>{t('Contraseñas débiles')}</h2><ul>{a.weak.map((id) => link(id))}</ul></div>}
    </section>
  )
}

export function ImportView({ projects, onDone }: { projects: Project[]; onDone: () => Promise<void> }) {
  const { busy, run } = useAction()
  const [p, setP] = useState<ImportPreview | null>(null)
  const [chosen, setChosen] = useState<Set<number>>(new Set())
  const [projectId, setProjectId] = useState('')
  const [finished, setFinished] = useState<number | null>(null)
  useEffect(() => () => { void api.importCancel() }, [])
  const pick = () => void run(async () => {
    const r = await api.importPick()
    if (!r) return
    setP(r); setFinished(null)
    setChosen(new Set(r.rows.flatMap((x, i) => (x.duplicate ? [] : [i]))))
  })
  const toggle = (i: number) => { const n = new Set(chosen); if (!n.delete(i)) n.add(i); setChosen(n) }
  return (
    <section>
      <Head title={t('Importar')}>{t('Acepta el CSV de Chrome, Edge, Firefox, Bitwarden y otros gestores.')}</Head>
      {finished !== null && (
        <div className="notice" role="status">
          <p><strong>{tn(finished, '{n} acceso importado.', '{n} accesos importados.')}</strong></p>
          <p>{t('Borra ahora el archivo CSV y vacía la papelera: contiene tus contraseñas sin cifrar.')}</p>
        </div>
      )}
      <button type="button" disabled={busy} onClick={pick}>{p ? t('Elegir otro archivo') : t('Elegir archivo CSV')}</button>
      {!p && finished === null && <p className="hint">{t('En Chrome: Configuración, Autocompletar, Gestor de contraseñas, Configuración, Exportar contraseñas.')}</p>}
      {p && (
        <>
          <p>{t('{file}: {n} accesos.', { file: p.file, n: p.rows.length })} {p.skipped > 0 && t('Filas sin contraseña omitidas: {n}.', { n: p.skipped })}</p>
          <div className="preview">
            <table>
              <thead><tr><th><span className="sr-only">{t('Importar')}</span></th><th>{t('Título')}</th><th>{t('Usuario')}</th><th>{t('Estado')}</th></tr></thead>
              <tbody>{p.rows.map((r, i) => (
                <tr key={i}>
                  <td><input type="checkbox" aria-label={`${t('Importar')} ${r.title}`} checked={chosen.has(i)} onChange={() => toggle(i)} /></td>
                  <td>{r.title}</td><td>{r.username}</td><td>{r.duplicate ? t('Ya existe') : t('Nuevo')}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Field label={t('Proyecto')}>{(id) => <select id={id} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{t('Sin proyecto')}</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>}</Field>
          <button type="button" className="primary" disabled={busy || !chosen.size}
            onClick={() => void run(async () => { setFinished(await api.importConfirm([...chosen], projectId || null)); setP(null); await onDone() })}>
            {t('Importar {n}', { n: chosen.size })}
          </button>
        </>
      )}
    </section>
  )
}

const EXPLAIN: Partial<Record<SyncStatus['state'], Key>> = {
  unavailable: 'No se encuentra la carpeta. Comprueba que el programa de la nube esté abierto. Mientras tanto todo se guarda en este equipo.',
  damaged: 'La copia de la nube no se puede leer y no se ha tocado. Recupera una versión anterior desde la web de tu nube, o muévela a otro lugar y sincroniza para crear una nueva.',
  'other-vault': 'El archivo «boveda.vault» de esa carpeta pertenece a otra bóveda y no se ha tocado. Elige otra carpeta.',
  'needs-password': 'La copia de la nube usa una contraseña maestra distinta, seguramente porque la cambiaste en otro equipo. Escríbela para combinar ambas.',
  error: 'No se pudo completar la sincronización. Tus datos locales están a salvo; vuelve a intentarlo.',
}

export function SettingsView({ sync, onRecoveryKey }: { sync: SyncStatus; onRecoveryKey: (k: string) => void }) {
  const toast = useToast()
  const { busy, run } = useAction()
  const [s, setS] = useState<Settings | null>(null)
  const [cloudPassword, setCloudPassword] = useState('')
  const [exportPassword, setExportPassword] = useState('')
  const [exported, setExported] = useState<{ path: string; count: number } | null>(null)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const load = useCallback(() => api.settings().then(setS), [])
  useEffect(() => { void load() }, [load])
  if (!s) return null
  const number = (label: string, key: 'autoLockMinutes' | 'clipboardSeconds', options: number[], one: Key, many: Key) => (
    <Field label={label}>{(id) => <select id={id} value={s[key]} onChange={(e) => {
      const n = { ...s, [key]: Number(e.target.value) }
      void run(async () => { await api.saveSettings({ autoLockMinutes: n.autoLockMinutes, clipboardSeconds: n.clipboardSeconds }); setS(n) }, 'Guardado')
    }}>{options.map((o) => <option key={o} value={o}>{tn(o, one, many)}</option>)}</select>}</Field>
  )
  return (
    <section>
      <Head title={t('Ajustes')} />
      <div className="block"><LanguageSelect /></div>
      <div className="block">
        <h2>{t('Copia en la nube')}</h2>
        {s.cloudFolder ? (
          <>
            <p className="path">{s.cloudFolder}</p>
            {sync.state === 'ok' && sync.at && <p>{t('Última sincronización: {date}', { date: formatDate(sync.at) })}</p>}
            {EXPLAIN[sync.state] && <p className="notice">{t(EXPLAIN[sync.state]!)}</p>}
            {sync.state === 'needs-password' && (
              <form onSubmit={submit(() => void run(async () => { await api.sync(cloudPassword); setCloudPassword('') }))}>
                <Field label={t('Contraseña de la copia en la nube')}>{(id) => <PasswordInput id={id} value={cloudPassword} onChange={setCloudPassword} required />}</Field>
                <button disabled={busy}>{t('Combinar')}</button>
              </form>
            )}
            {sync.conflictCopies > 0 && (
              <p className="notice">{t('Tu nube creó archivos duplicados: {n}.', { n: sync.conflictCopies })} <button type="button" className="link" disabled={busy} onClick={() => void run(async () => {
                const r = await api.mergeCopies()
                toast(r.skipped ? t('Combinados: {merged}. Usan otra contraseña y no se tocaron: {skipped}.', r) : t('Combinados: {merged}.', r), r.skipped ? 'error' : 'ok')
              })}>{t('Combinar duplicados')}</button></p>
            )}
            <div className="row">
              <button type="button" disabled={busy} onClick={() => void run(() => api.sync())}>{t('Sincronizar ahora')}</button>
              <button type="button" className="quiet" disabled={busy} onClick={() => void run(async () => { await api.pickCloudFolder(); await load() })}>{t('Cambiar carpeta')}</button>
              <button type="button" className="quiet" disabled={busy} onClick={() => void run(async () => { await api.disableCloud(); await load() }, 'Nube desactivada')}>{t('Desactivar')}</button>
            </div>
          </>
        ) : (
          <>
            <p>{t('Elige una carpeta que ya sincronice Google Drive, OneDrive o Dropbox. Ahí solo se guarda el archivo cifrado. Usa una cuenta personal, no una institucional que puedas perder.')}</p>
            <button type="button" disabled={busy} onClick={() => void run(async () => { await api.pickCloudFolder(); await load() })}>{t('Elegir carpeta')}</button>
          </>
        )}
      </div>
      <div className="block">
        <h2>{t('Bloqueo y portapapeles')}</h2>
        {number(t('Bloquear sin actividad tras'), 'autoLockMinutes', [1, 2, 5, 10, 15, 30], '{n} minuto', '{n} minutos')}
        {number(t('Borrar lo copiado tras'), 'clipboardSeconds', [10, 20, 30, 60, 120], '{n} segundos', '{n} segundos')}
      </div>
      <div className="block">
        <h2>{t('Archivo de la bóveda')}</h2>
        <p className="path">{s.vaultPath}</p>
        <p className="hint">{t('Junto a él, la carpeta «copias» conserva las 10 versiones anteriores.')}</p>
        <div className="row">
          <button type="button" onClick={() => void run(() => api.showVault())}>{t('Mostrar en la carpeta')}</button>
          <button type="button" className="quiet" disabled={busy} onClick={() => void run(async () => { if (await api.moveVault()) toast(t('Bóveda movida')); await load() })}>{t('Mover a otra carpeta')}</button>
        </div>
      </div>
      <form className="block" onSubmit={submit(() => void run(async () => {
        const r = await api.exportKdbx(exportPassword)
        setExportPassword('')
        if (r) setExported(r)
      }))}>
        <h2>{t('Exportar a KeePassXC')}</h2>
        <p>{t('Crea un archivo .kdbx cifrado con todo tu contenido, que KeePassXC abre con tu contraseña maestra. Esta bóveda no cambia.')}</p>
        <Field label={t('Confirma tu contraseña maestra')}>{(id) => <PasswordInput id={id} value={exportPassword} onChange={setExportPassword} required />}</Field>
        <button disabled={busy}>{busy ? t('Exportando…') : t('Exportar')}</button>
        {exported && (
          <div className="notice" role="status">
            <p><strong>{tn(exported.count, '{n} elemento exportado.', '{n} elementos exportados.')}</strong></p>
            <p className="path">{exported.path}</p>
            <p>{t('Ábrelo en KeePassXC y revisa varios elementos antes de dejar de usar esta bóveda.')}</p>
          </div>
        )}
      </form>
      <form className="block" onSubmit={submit(() => void run(async () => {
        if (next !== repeat) throw new Error(t('Las dos contraseñas nuevas no coinciden.'))
        onRecoveryKey((await api.changePassword(current, next)).recoveryKey)
      }))}>
        <h2>{t('Cambiar la contraseña maestra')}</h2>
        <p>{t('Recibirás también una clave de recuperación nueva. Las copias antiguas seguirán abriéndose con la contraseña anterior: bórralas si crees que alguien la conoce.')}</p>
        <Field label={t('Contraseña actual')}>{(id) => <PasswordInput id={id} value={current} onChange={setCurrent} required />}</Field>
        <NewPassword label={t('Contraseña nueva')} value={next} repeat={repeat} setValue={setNext} setRepeat={setRepeat} />
        <button disabled={busy}>{busy ? t('Cambiando…') : t('Cambiar contraseña')}</button>
      </form>
    </section>
  )
}
