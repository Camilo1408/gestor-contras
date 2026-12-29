import { useCallback, useEffect, useState } from 'react'
import type { Audit } from '../../core/audit'
import type { GeneratorOptions } from '../../core/generator'
import type { Project } from '../../core/model'
import type { ImportPreview, ListEntry, Settings, SyncStatus } from '../../shared/api'
import { NewPassword } from './Gate'
import { api, messageOf } from './api'
import { Field, PasswordInput, SecretText, formatDate, submit, useAction, useToast } from './ui'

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
      <Head title="Generador" />
      <div className="generated">{phrase ? <code className="secret phrase">{value}</code> : <SecretText value={value} />}</div>
      <div className="row">
        <button type="button" className="primary" onClick={() => void run(() => api.copyText(value), 'Copiado. Se borrará en unos segundos.')}>Copiar</button>
        <button type="button" onClick={make}>Generar otra</button>
      </div>
      <fieldset className="choices">
        <legend>Tipo</legend>
        <label className="check"><input type="radio" checked={!phrase} onChange={() => setPhrase(false)} />Caracteres</label>
        <label className="check"><input type="radio" checked={phrase} onChange={() => setPhrase(true)} />Frase pronunciable</label>
      </fieldset>
      <Field label={phrase ? `Palabras: ${n}` : `Longitud: ${n}`}>
        {(id) => <input id={id} type="range" min={phrase ? 4 : 8} max={phrase ? 10 : 64} value={n} onChange={(e) => (phrase ? setWords : setLength)(Number(e.target.value))} />}
      </Field>
      {!phrase && (
        <fieldset className="choices">
          <legend>Incluir</legend>
          {([['upper', 'Mayúsculas'], ['digits', 'Números'], ['symbols', 'Símbolos']] as const).map(([k, label]) => (
            <label className="check" key={k}><input type="checkbox" checked={sets[k]} onChange={(e) => setSets({ ...sets, [k]: e.target.checked })} />{label}</label>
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
  const when = (d: number) => (d < 0 ? `venció hace ${-d} día${d === -1 ? '' : 's'}` : d === 0 ? 'vence hoy' : `vence en ${d} día${d === 1 ? '' : 's'}`)
  return (
    <section>
      <Head title="Revisión">Se calcula en este equipo, sin consultar ningún servicio.</Head>
      {!a.weak.length && !a.reused.length && !a.expiring.length && <p>No hay contraseñas débiles ni repetidas, ni claves por vencer.</p>}
      {a.expiring.length > 0 && <div className="block"><h2>Claves por vencer</h2><ul>{a.expiring.map((e) => link(e.id, when(e.days)))}</ul></div>}
      {a.reused.length > 0 && (
        <div className="block"><h2>Contraseñas repetidas</h2>
          {a.reused.map((g) => <ul className="reused" key={g[0]}>{g.map((id) => link(id))}</ul>)}
        </div>
      )}
      {a.weak.length > 0 && <div className="block"><h2>Contraseñas débiles</h2><ul>{a.weak.map((id) => link(id))}</ul></div>}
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
      <Head title="Importar">Acepta el CSV de Chrome, Edge, Firefox, Bitwarden y otros gestores.</Head>
      {finished !== null && (
        <div className="notice" role="status">
          <p><strong>{finished} accesos importados.</strong></p>
          <p>Borra ahora el archivo CSV y vacía la papelera: contiene tus contraseñas sin cifrar.</p>
        </div>
      )}
      <button type="button" disabled={busy} onClick={pick}>{p ? 'Elegir otro archivo' : 'Elegir archivo CSV'}</button>
      {!p && finished === null && <p className="hint">En Chrome: Configuración, Autocompletar, Gestor de contraseñas, Configuración, Exportar contraseñas.</p>}
      {p && (
        <>
          <p>{p.file}: {p.rows.length} accesos{p.skipped > 0 && `, ${p.skipped} filas sin contraseña omitidas`}.</p>
          <div className="preview">
            <table>
              <thead><tr><th><span className="sr-only">Importar</span></th><th>Título</th><th>Usuario</th><th>Estado</th></tr></thead>
              <tbody>{p.rows.map((r, i) => (
                <tr key={i}>
                  <td><input type="checkbox" aria-label={`Importar ${r.title}`} checked={chosen.has(i)} onChange={() => toggle(i)} /></td>
                  <td>{r.title}</td><td>{r.username}</td><td>{r.duplicate ? 'Ya existe' : 'Nuevo'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Field label="Proyecto">{(id) => <select id={id} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Sin proyecto</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>}</Field>
          <button type="button" className="primary" disabled={busy || !chosen.size}
            onClick={() => void run(async () => { setFinished(await api.importConfirm([...chosen], projectId || null)); setP(null); await onDone() })}>
            Importar {chosen.size}
          </button>
        </>
      )}
    </section>
  )
}

const EXPLAIN: Partial<Record<SyncStatus['state'], string>> = {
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
  const number = (label: string, key: 'autoLockMinutes' | 'clipboardSeconds', options: number[], unit: string) => (
    <Field label={label}>{(id) => <select id={id} value={s[key]} onChange={(e) => {
      const n = { ...s, [key]: Number(e.target.value) }
      void run(async () => { await api.saveSettings({ autoLockMinutes: n.autoLockMinutes, clipboardSeconds: n.clipboardSeconds }); setS(n) }, 'Guardado')
    }}>{options.map((o) => <option key={o} value={o}>{o} {unit}{o > 1 ? 's' : ''}</option>)}</select>}</Field>
  )
  return (
    <section>
      <Head title="Ajustes" />
      <div className="block">
        <h2>Copia en la nube</h2>
        {s.cloudFolder ? (
          <>
            <p className="path">{s.cloudFolder}</p>
            {sync.state === 'ok' && sync.at && <p>Última sincronización: {formatDate(sync.at)}</p>}
            {EXPLAIN[sync.state] && <p className="notice">{EXPLAIN[sync.state]}</p>}
            {sync.state === 'needs-password' && (
              <form onSubmit={submit(() => void run(async () => { await api.sync(cloudPassword); setCloudPassword('') }))}>
                <Field label="Contraseña de la copia en la nube">{(id) => <PasswordInput id={id} value={cloudPassword} onChange={setCloudPassword} required />}</Field>
                <button disabled={busy}>Combinar</button>
              </form>
            )}
            {sync.conflictCopies > 0 && (
              <p className="notice">Tu nube creó {sync.conflictCopies} archivo(s) duplicado(s). <button type="button" className="link" disabled={busy} onClick={() => void run(async () => {
                const r = await api.mergeCopies()
                toast(r.skipped ? `${r.merged} combinados; ${r.skipped} usan otra contraseña y no se tocaron.` : `${r.merged} combinados.`, r.skipped ? 'error' : 'ok')
              })}>Combinar duplicados</button></p>
            )}
            <div className="row">
              <button type="button" disabled={busy} onClick={() => void run(() => api.sync())}>Sincronizar ahora</button>
              <button type="button" className="quiet" disabled={busy} onClick={() => void run(async () => { await api.pickCloudFolder(); await load() })}>Cambiar carpeta</button>
              <button type="button" className="quiet" disabled={busy} onClick={() => void run(async () => { await api.disableCloud(); await load() }, 'Nube desactivada')}>Desactivar</button>
            </div>
          </>
        ) : (
          <>
            <p>Elige una carpeta que ya sincronice Google Drive, OneDrive o Dropbox. Ahí solo se guarda el archivo cifrado. Usa una cuenta personal, no una institucional que puedas perder.</p>
            <button type="button" disabled={busy} onClick={() => void run(async () => { await api.pickCloudFolder(); await load() })}>Elegir carpeta</button>
          </>
        )}
      </div>
      <div className="block">
        <h2>Bloqueo y portapapeles</h2>
        {number('Bloquear sin actividad tras', 'autoLockMinutes', [1, 2, 5, 10, 15, 30], 'minuto')}
        {number('Borrar lo copiado tras', 'clipboardSeconds', [10, 20, 30, 60, 120], 'segundo')}
      </div>
      <div className="block">
        <h2>Archivo de la bóveda</h2>
        <p className="path">{s.vaultPath}</p>
        <p className="hint">Junto a él, la carpeta «copias» conserva las 10 versiones anteriores.</p>
        <div className="row">
          <button type="button" onClick={() => void run(() => api.showVault())}>Mostrar en la carpeta</button>
          <button type="button" className="quiet" disabled={busy} onClick={() => void run(async () => { if (await api.moveVault()) toast('Bóveda movida'); await load() })}>Mover a otra carpeta</button>
        </div>
      </div>
      <form className="block" onSubmit={submit(() => void run(async () => {
        const r = await api.exportKdbx(exportPassword)
        setExportPassword('')
        if (r) setExported(r)
      }))}>
        <h2>Exportar a KeePassXC</h2>
        <p>Crea un archivo .kdbx cifrado con todo tu contenido, que KeePassXC abre con tu contraseña maestra. Esta bóveda no cambia.</p>
        <Field label="Confirma tu contraseña maestra">{(id) => <PasswordInput id={id} value={exportPassword} onChange={setExportPassword} required />}</Field>
        <button disabled={busy}>{busy ? 'Exportando…' : 'Exportar'}</button>
        {exported && (
          <div className="notice" role="status">
            <p><strong>{exported.count} {exported.count === 1 ? 'elemento exportado' : 'elementos exportados'}.</strong></p>
            <p className="path">{exported.path}</p>
            <p>Ábrelo en KeePassXC y revisa varios elementos antes de dejar de usar esta bóveda.</p>
          </div>
        )}
      </form>
      <form className="block" onSubmit={submit(() => void run(async () => {
        if (next !== repeat) throw new Error('Las dos contraseñas nuevas no coinciden.')
        onRecoveryKey((await api.changePassword(current, next)).recoveryKey)
      }))}>
        <h2>Cambiar la contraseña maestra</h2>
        <p>Recibirás también una clave de recuperación nueva. Las copias antiguas seguirán abriéndose con la contraseña anterior: bórralas si crees que alguien la conoce.</p>
        <Field label="Contraseña actual">{(id) => <PasswordInput id={id} value={current} onChange={setCurrent} required />}</Field>
        <NewPassword label="Contraseña nueva" value={next} repeat={repeat} setValue={setNext} setRepeat={setRepeat} />
        <button disabled={busy}>{busy ? 'Cambiando…' : 'Cambiar contraseña'}</button>
      </form>
    </section>
  )
}
