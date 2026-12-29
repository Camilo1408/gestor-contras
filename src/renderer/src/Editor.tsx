import { useEffect, useState } from 'react'
import type { ItemContent, ItemType, Project } from '../../core/model'
import { api, messageOf } from './api'
import { type Key, t } from './i18n'
import { ENVIRONMENTS, Field, PasswordInput, TYPES, submit, useToast } from './ui'

function blank(type: ItemType, projectId: string | null): ItemContent {
  const common = { title: '', projectId, tags: [], favorite: false, notes: '' }
  switch (type) {
    case 'login': return { ...common, type, username: '', password: '', url: '', totp: '' }
    case 'apikey': return { ...common, type, variable: '', value: '', service: '', environment: 'production', expiresAt: '' }
    case 'link': return { ...common, type, url: '', description: '' }
    case 'recovery': return { ...common, type, service: '', codes: [] }
    case 'note': return { ...common, type, body: '' }
  }
}

export function Editor({ id, type, projects, projectId, setDirty, onSaved, onCancel }: {
  id: string | null; type: ItemType | null; projects: Project[]; projectId: string | null
  setDirty: (d: boolean) => void; onSaved: (id: string) => void; onCancel: () => void
}) {
  const toast = useToast()
  const [c, setC] = useState<ItemContent | null>(type ? blank(type, projectId) : null)
  const [tags, setTags] = useState('')
  const [codes, setCodes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (id) {
      api.editable(id).then((r) => {
        setC(r)
        setTags(r.tags.join(', '))
        if (r.type === 'recovery') setCodes(r.codes.map((x) => x.code).join('\n'))
      }, (e) => toast(messageOf(e), 'error'))
    }
    return () => setDirty(false)
  }, [id, setDirty, toast])

  if (!c) return null
  const set = (change: object) => { setDirty(true); setC({ ...c, ...change } as ItemContent) }
  const text = (label: Key, key: string, value: string, extra: { hint?: string; type?: string; autoFocus?: boolean; required?: boolean } = {}) => (
    <Field label={t(label)} hint={extra.hint}>
      {(fid) => <input id={fid} type={extra.type ?? 'text'} value={value} autoFocus={extra.autoFocus} required={extra.required}
        autoComplete="off" spellCheck={false} onChange={(e) => set({ [key]: e.target.value })} />}
    </Field>
  )

  const save = async () => {
    setBusy(true); setError('')
    try {
      const content: ItemContent = { ...c, tags: [...new Set(tags.split(',').map((x) => x.trim()).filter(Boolean))] }
      if (content.type === 'recovery') {
        // Conserva la marca de usado de los códigos que no cambiaron.
        const used = new Set(content.codes.filter((x) => x.used).map((x) => x.code))
        content.codes = codes.split('\n').map((x) => x.trim()).filter(Boolean).map((code) => ({ code, used: used.has(code) }))
      }
      onSaved(await api.saveItem(id, content))
    } catch (e) { setError(messageOf(e)); setBusy(false) }
  }

  return (
    <form className="editor" onSubmit={submit(() => void save())}>
      <header className="pane-head">
        <p className="kicker">{t(TYPES[c.type].one)}</p>
        <h1>{id ? t('Editar') : t('Añadir')}</h1>
      </header>
      {text('Título', 'title', c.title, { autoFocus: true, required: true })}
      {c.type === 'login' && (
        <>
          {text('Usuario o correo', 'username', c.username)}
          <Field label={t('Contraseña')}>{(fid) => <PasswordInput id={fid} value={c.password} onChange={(password) => set({ password })} />}</Field>
          <button type="button" className="link" onClick={() => void api.generate({ mode: 'password', length: 20, upper: true, digits: true, symbols: true }).then((password) => set({ password }))}>{t('Generar una contraseña segura')}</button>
          {text('Dirección web', 'url', c.url)}
          <Field label={t('Clave 2FA')} hint={t('Opcional. La clave de texto que muestra el sitio junto al código QR, o su enlace otpauth://.')}>
            {(fid) => <PasswordInput id={fid} value={c.totp} onChange={(totp) => set({ totp })} />}
          </Field>
        </>
      )}
      {c.type === 'apikey' && (
        <>
          {text('Servicio', 'service', c.service, { hint: t('Por ejemplo Vercel, Render o Stripe.') })}
          {text('Nombre de la variable', 'variable', c.variable, { hint: t('Por ejemplo DATABASE_URL.') })}
          <Field label={t('Valor')}>{(fid) => <PasswordInput id={fid} value={c.value} onChange={(value) => set({ value })} />}</Field>
          <Field label={t('Entorno')}>
            {(fid) => <select id={fid} value={c.environment} onChange={(e) => set({ environment: e.target.value })}>
              {Object.entries(ENVIRONMENTS).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
            </select>}
          </Field>
          {text('Vence', 'expiresAt', c.expiresAt, { type: 'date', hint: t('Opcional. La revisión te avisará 30 días antes.') })}
        </>
      )}
      {c.type === 'link' && <>{text('Dirección web', 'url', c.url, { required: true })}{text('Descripción', 'description', c.description, { hint: t('Panel, repositorio, despliegue…') })}</>}
      {c.type === 'recovery' && (
        <>
          {text('Servicio', 'service', c.service)}
          <Field label={t('Códigos')} hint={t('Uno por línea.')}>
            {(fid) => <textarea id={fid} className="secret-input" rows={8} value={codes} spellCheck={false} onChange={(e) => { setDirty(true); setCodes(e.target.value) }} />}
          </Field>
        </>
      )}
      {c.type === 'note' && (
        <Field label={t('Contenido')}>{(fid) => <textarea id={fid} rows={12} value={c.body} spellCheck={false} onChange={(e) => set({ body: e.target.value })} />}</Field>
      )}
      <Field label={t('Proyecto')}>
        {(fid) => <select id={fid} value={projects.some((p) => p.id === c.projectId) ? c.projectId ?? '' : ''} onChange={(e) => set({ projectId: e.target.value || null })}>
          <option value="">{t('Sin proyecto')}</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>}
      </Field>
      <Field label={t('Etiquetas')} hint={t('Separadas por comas.')}>{(fid) => <input id={fid} value={tags} onChange={(e) => { setDirty(true); setTags(e.target.value) }} />}</Field>
      {c.type !== 'note' && <Field label={t('Notas')}>{(fid) => <textarea id={fid} rows={3} value={c.notes} spellCheck={false} onChange={(e) => set({ notes: e.target.value })} />}</Field>}
      <label className="check"><input type="checkbox" checked={c.favorite} onChange={(e) => set({ favorite: e.target.checked })} />{t('Favorito')}</label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row sticky">
        <button className="primary" disabled={busy}>{busy ? t('Guardando…') : t('Guardar')}</button>
        <button type="button" className="quiet" onClick={onCancel}>{t('Cancelar')}</button>
      </div>
    </form>
  )
}
