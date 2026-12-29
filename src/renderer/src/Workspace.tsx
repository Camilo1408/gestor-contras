import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ItemType } from '../../core/model'
import type { ListEntry, Snapshot, SyncState, SyncStatus } from '../../shared/api'
import { Detail } from './Detail'
import { Editor } from './Editor'
import { ProjectForm } from './ProjectForm'
import { AuditView, GeneratorView, ImportView, SettingsView } from './Tools'
import { api, messageOf, onEvent } from './api'
import { type Key, locale, t, tn } from './i18n'
import { ENVIRONMENTS, TYPES, TypeIcon, useToast } from './ui'

type Filter = { kind: 'all' } | { kind: 'favorites' } | { kind: 'type'; type: ItemType } | { kind: 'project'; id: string }
type Tool = 'generator' | 'audit' | 'import' | 'settings'
type Pane =
  | { kind: 'empty' } | { kind: 'item'; id: string } | { kind: 'edit'; id: string } | { kind: 'new'; type: ItemType }
  | { kind: 'project'; id: string | null } | { kind: Tool }

const TOOLS: Record<Tool, Key> = { generator: 'Generador', audit: 'Revisión', import: 'Importar', settings: 'Ajustes' }
const SYNC: Record<SyncState, Key> = {
  off: 'Solo en este equipo', ok: 'Nube al día', unavailable: 'Nube no disponible', damaged: 'Copia de la nube dañada',
  'other-vault': 'La nube tiene otra bóveda', 'needs-password': 'La nube pide contraseña', error: 'Error al sincronizar',
}
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Workspace({ sync, onRecoveryKey }: { sync: SyncStatus; onRecoveryKey: (k: string) => void }) {
  const toast = useToast()
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [filter, setFilter] = useState<Filter>({ kind: 'all' })
  const [query, setQuery] = useState('')
  const [pane, setPane] = useState<Pane>({ kind: 'empty' })
  const [version, setVersion] = useState(0)
  const [adding, setAdding] = useState(false)
  const dirty = useRef(false)
  const [pending, setPending] = useState<(() => void) | null>(null)
  const search = useRef<HTMLInputElement>(null)

  const reload = useCallback(async () => {
    try {
      setSnap(await api.snapshot())
      setVersion((v) => v + 1)
    } catch (e) { toast(messageOf(e), 'error') }
  }, [toast])

  useEffect(() => {
    void reload()
    return onEvent((e) => { if (e === 'changed') void reload() })
  }, [reload])

  const guard = useCallback((fn: () => void) => { if (dirty.current) setPending(() => fn); else fn() }, [])
  const go = useCallback((next: Pane) => guard(() => { setAdding(false); setPane(next) }), [guard])
  const setDirty = useCallback((d: boolean) => { dirty.current = d; if (!d) setPending(null) }, [])

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'f') { e.preventDefault(); search.current?.focus(); search.current?.select() }
      if (k === 'n') { e.preventDefault(); guard(() => setAdding(true)) }
      if (k === 'l') { e.preventDefault(); void api.lock() }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [guard])

  const projectName = useMemo(() => new Map(snap?.projects.map((p) => [p.id, p.name])), [snap])
  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean)
    return (snap?.items ?? [])
      .filter((i) => filter.kind === 'all' || (filter.kind === 'favorites' && i.favorite)
        || (filter.kind === 'type' && i.type === filter.type) || (filter.kind === 'project' && i.projectId === filter.id))
      .filter((i) => {
        const hay = fold([i.title, i.subtitle, ...i.tags, projectName.get(i.projectId ?? '') ?? '', t(TYPES[i.type].one)].join(' '))
        return words.every((w) => hay.includes(w))
      })
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.title.localeCompare(b.title, locale()))
  }, [snap, filter, query, projectName])

  if (!snap) return null

  const project = filter.kind === 'project' ? snap.projects.find((p) => p.id === filter.id) : undefined
  const heading = filter.kind === 'type' ? t(TYPES[filter.type].many) : filter.kind === 'favorites' ? t('Favoritos') : project?.name ?? t('Todo')
  const saved = async (next: Pane) => { setDirty(false); setPane(next); await reload() }
  const count = (fn: (i: ListEntry) => boolean) => snap.items.filter(fn).length
  const nav = (label: string, active: boolean, f: Filter, n: number, type?: ItemType) => (
    <li key={label + JSON.stringify(f)}>
      <button type="button" className="nav" aria-current={active || undefined} onClick={() => setFilter(f)}>
        {type && <TypeIcon type={type} />}<span className="nav-label">{label}</span><span className="count">{n}</span>
      </button>
    </li>
  )
  // En la vista de proyecto, los elementos se agrupan por tipo.
  const groups: [string | null, ListEntry[]][] = project
    ? (Object.keys(TYPES) as ItemType[]).map((type) => [t(TYPES[type].many), shown.filter((i) => i.type === type)] as [string, ListEntry[]]).filter(([, l]) => l.length)
    : [[null, shown]]

  return (
    <div className="workspace">
      <nav className="sidebar" aria-label={t('Secciones')}>
        <ul>
          {nav(t('Todo'), filter.kind === 'all', { kind: 'all' }, snap.items.length)}
          {nav(t('Favoritos'), filter.kind === 'favorites', { kind: 'favorites' }, count((i) => i.favorite))}
        </ul>
        <ul>
          {(Object.keys(TYPES) as ItemType[]).map((type) =>
            nav(type === 'recovery' ? t('Códigos') : t(TYPES[type].many), filter.kind === 'type' && filter.type === type, { kind: 'type', type }, count((i) => i.type === type), type))}
        </ul>
        <div className="projects">
          <h2>{t('Proyectos')}</h2>
          <ul>
            {[...snap.projects].sort((a, b) => a.name.localeCompare(b.name, locale())).map((p) =>
              nav(p.name, project?.id === p.id, { kind: 'project', id: p.id }, count((i) => i.projectId === p.id)))}
          </ul>
          <button type="button" className="link" onClick={() => go({ kind: 'project', id: null })}>{t('Nuevo proyecto')}</button>
        </div>
        <ul className="tools">
          {(Object.keys(TOOLS) as Tool[]).map((tool) => (
            <li key={tool}><button type="button" className="nav" aria-current={pane.kind === tool || undefined} onClick={() => go({ kind: tool })}>{t(TOOLS[tool])}</button></li>
          ))}
        </ul>
        <button type="button" className={`sync ${sync.state}`} onClick={() => go({ kind: 'settings' })}>
          {t(SYNC[sync.state])}{sync.conflictCopies > 0 && ` · ${tn(sync.conflictCopies, '{n} duplicado', '{n} duplicados')}`}
        </button>
        <button type="button" className="lock" title="Ctrl+L" onClick={() => void api.lock()}>{t('Bloquear')}</button>
      </nav>

      <section className="list" aria-label={heading}>
        <header>
          <input ref={search} type="search" placeholder={t('Buscar')} aria-label={t('Buscar')} title="Ctrl+F" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="list-title">
            <h1>{heading}</h1>
            <button type="button" className="primary small" aria-expanded={adding} title="Ctrl+N" onClick={() => guard(() => setAdding(!adding))}>{t('Añadir')}</button>
          </div>
          {adding && (
            <ul className="add-menu">
              {(Object.keys(TYPES) as ItemType[]).map((type) => (
                <li key={type}><button type="button" onClick={() => go({ kind: 'new', type })}><TypeIcon type={type} />{t(TYPES[type].one)}</button></li>
              ))}
            </ul>
          )}
          {project && (
            <p className="project-note">{project.description} <button type="button" className="link" onClick={() => go({ kind: 'project', id: project.id })}>{t('Editar proyecto')}</button></p>
          )}
        </header>
        <div className="entries">
          {!shown.length && (
            <p className="empty">{query ? t('Nada coincide con «{query}».', { query })
              : snap.items.length === 0 ? t('Aún no hay nada guardado. Pulsa «Añadir» o importa las contraseñas de tu navegador desde «Importar».')
              : t('Esta sección está vacía.')}</p>
          )}
          {groups.map(([label, items]) => (
            <div key={label ?? 'all'}>
              {label && <h2>{label}</h2>}
              <ul>
                {items.map((i) => (
                  <li key={i.id}>
                    <button type="button" className="entry" aria-current={(pane.kind === 'item' || pane.kind === 'edit') && pane.id === i.id ? true : undefined}
                      onClick={() => go({ kind: 'item', id: i.id })}>
                      <TypeIcon type={i.type} />
                      <span className="entry-text">
                        <strong>{i.title}</strong>
                        <span>{[i.subtitle, i.environment && t(ENVIRONMENTS[i.environment as keyof typeof ENVIRONMENTS]),
                          i.codesLeft !== undefined && t('{n} sin usar', { n: i.codesLeft })].filter(Boolean).join(' · ') || t(TYPES[i.type].one)}</span>
                      </span>
                      {i.favorite && <span className="star" aria-label={t('Favorito')}>★</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <main className="pane">
        {pending && (
          <div className="unsaved" role="alert">
            <span>{t('Tienes cambios sin guardar.')}</span>
            <button type="button" className="quiet danger" onClick={() => { const fn = pending; setDirty(false); fn() }}>{t('Descartar')}</button>
            <button type="button" autoFocus onClick={() => setPending(null)}>{t('Seguir editando')}</button>
          </div>
        )}
        {pane.kind === 'empty' && <p className="empty">{t('Elige un elemento de la lista para ver sus datos.')}</p>}
        {pane.kind === 'item' && (
          <Detail key={pane.id} id={pane.id} version={version} projectName={projectName} onChanged={reload}
            onEdit={() => setPane({ kind: 'edit', id: pane.id })} onGone={() => { setPane({ kind: 'empty' }); void reload() }} />
        )}
        {(pane.kind === 'edit' || pane.kind === 'new') && (
          <Editor key={pane.kind === 'edit' ? pane.id : pane.type} id={pane.kind === 'edit' ? pane.id : null}
            type={pane.kind === 'new' ? pane.type : null} projects={snap.projects} projectId={project?.id ?? null} setDirty={setDirty}
            onSaved={(id) => void saved({ kind: 'item', id })}
            onCancel={() => go(pane.kind === 'edit' ? { kind: 'item', id: pane.id } : { kind: 'empty' })} />
        )}
        {pane.kind === 'project' && (
          <ProjectForm key={pane.id ?? 'new'} project={snap.projects.find((p) => p.id === pane.id) ?? null}
            onSaved={(id) => { setFilter({ kind: 'project', id }); void saved({ kind: 'empty' }) }}
            onDeleted={() => { setFilter({ kind: 'all' }); void saved({ kind: 'empty' }) }} onCancel={() => setPane({ kind: 'empty' })} />
        )}
        {pane.kind === 'generator' && <GeneratorView />}
        {pane.kind === 'audit' && <AuditView version={version} items={snap.items} onOpen={(id) => go({ kind: 'item', id })} />}
        {pane.kind === 'import' && <ImportView projects={snap.projects} onDone={reload} />}
        {pane.kind === 'settings' && <SettingsView sync={sync} onRecoveryKey={onRecoveryKey} />}
      </main>
    </div>
  )
}
