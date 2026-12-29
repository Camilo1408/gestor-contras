import { useEffect, useState } from 'react'
import type { Detail as DetailData, SecretField, SecretRef } from '../../shared/api'
import { api, messageOf } from './api'
import { type Key, locale, t } from './i18n'
import { ConfirmButton, ENVIRONMENTS, SecretText, TYPES, formatDate, useAction, useToast } from './ui'

function SecretRow({ label, target, tick }: { label: string; target: SecretRef; tick: number }) {
  const { run } = useAction()
  const [value, setValue] = useState<string | null>(null)
  useEffect(() => setValue(null), [tick])
  return (
    <div className="datum">
      <dt>{label}</dt>
      <dd>
        {value === null ? <span className="masked" aria-label={t('Oculto')}>••••••••••••</span> : <SecretText value={value} />}
        <span className="actions">
          <button type="button" onClick={() => void run(() => api.copySecret(target), 'Copiado. Se borrará en unos segundos.')}>{t('Copiar')}</button>
          <button type="button" className="quiet" onClick={() => value === null ? void run(async () => setValue(await api.reveal(target))) : setValue(null)}>
            {value === null ? t('Ver') : t('Ocultar')}
          </button>
        </span>
      </dd>
    </div>
  )
}

function TextRow({ label, value, url }: { label: string; value: string; url?: boolean }) {
  const { run } = useAction()
  if (!value) return null
  return (
    <div className="datum">
      <dt>{label}</dt>
      <dd>
        <span className="plain">{value}</span>
        <span className="actions">
          {url && <button type="button" onClick={() => void run(() => api.openUrl(value))}>{t('Abrir')}</button>}
          <button type="button" className="quiet" onClick={() => void run(() => api.copyText(value), 'Copiado')}>{t('Copiar')}</button>
        </span>
      </dd>
    </div>
  )
}

function TotpRow({ id }: { id: string }) {
  const { run } = useAction()
  const [state, setState] = useState<{ code: string; expiresAt: number } | null>(null)
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState('')
  const expired = !state || now >= state.expiresAt
  useEffect(() => {
    if (expired) api.totp(id).then(setState, (e) => setError(messageOf(e)))
  }, [id, expired])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  const left = state ? Math.max(0, Math.ceil((state.expiresAt - now) / 1000)) : 0
  return (
    <div className="datum">
      <dt>{t('Código 2FA')}</dt>
      <dd>
        {error ? <span className="error">{error}</span>
          : <span className="totp" data-testid="totp">{state?.code.replace(/^(.{3})/, '$1 ')}<small className={left <= 5 ? 'soon' : undefined}>{left} s</small></span>}
        <span className="actions"><button type="button" disabled={!state} onClick={() => void run(() => api.copyTotp(id), 'Código copiado')}>{t('Copiar')}</button></span>
      </dd>
    </div>
  )
}

const FIELD: Partial<Record<DetailData['content']['type'], [SecretField, Key]>> = {
  login: ['password', 'Contraseña'], apikey: ['value', 'Valor'], note: ['body', 'Contenido'],
}

export function Detail({ id, version, projectName, onEdit, onChanged, onGone }: {
  id: string; version: number; projectName: Map<string, string>
  onEdit: () => void; onChanged: () => Promise<void>; onGone: () => void
}) {
  const toast = useToast()
  const { run } = useAction()
  const [d, setD] = useState<DetailData | null>(null)

  useEffect(() => {
    let alive = true
    api.detail(id).then((r) => { if (alive) setD(r) }, (e) => { if (alive) { toast(messageOf(e), 'error'); onGone() } })
    return () => { alive = false }
    // onGone cambia en cada render del padre; solo importan el elemento y su versión.
  }, [id, version, toast])

  if (!d) return null
  const c = d.content
  const secret = FIELD[c.type]
  const project = projectName.get(c.projectId ?? '')

  return (
    <article>
      <header className="pane-head">
        <p className="kicker">{[t(TYPES[c.type].one), project].filter(Boolean).join(' / ')}</p>
        <h1>{c.title}</h1>
        <div className="row">
          <button type="button" onClick={onEdit}>{t('Editar')}</button>
          <ConfirmButton confirm={t('Eliminar para siempre')} onConfirm={() => void run(async () => { await api.deleteItem(id); onGone() }, 'Eliminado')}>{t('Eliminar')}</ConfirmButton>
        </div>
      </header>
      <dl>
        {c.type === 'login' && <TextRow label={t('Usuario')} value={c.username} />}
        {c.type === 'apikey' && <><TextRow label={t('Servicio')} value={c.service} /><TextRow label={t('Variable')} value={c.variable} /></>}
        {c.type === 'recovery' && <TextRow label={t('Servicio')} value={c.service} />}
        {secret && d.hasSecret && <SecretRow label={t(secret[1])} target={{ id, field: secret[0] }} tick={d.updatedAt} />}
        {d.hasTotp && <TotpRow id={id} />}
        {(c.type === 'login' || c.type === 'link') && <TextRow label={t('Dirección')} value={c.url} url />}
        {c.type === 'link' && c.description && <div className="datum"><dt>{t('Descripción')}</dt><dd className="notes">{c.description}</dd></div>}
        {c.type === 'apikey' && <div className="datum"><dt>{t('Entorno')}</dt><dd>{t(ENVIRONMENTS[c.environment])}</dd></div>}
        {c.type === 'apikey' && c.expiresAt && (
          <div className="datum"><dt>{t('Vence')}</dt><dd>{new Date(`${c.expiresAt}T12:00:00`).toLocaleDateString(locale(), { dateStyle: 'long' })}</dd></div>
        )}
        {c.type === 'recovery' && d.codes.map((code, index) => (
          <div className={code.used ? 'code used' : 'code'} key={index}>
            <SecretRow label={t('Código {n}', { n: index + 1 })} target={{ id, field: 'code', index }} tick={d.updatedAt} />
            <label className="check"><input type="checkbox" checked={code.used}
              onChange={(e) => { const used = e.target.checked; void run(async () => { await api.setCodeUsed(id, index, used); await onChanged() }) }} />{t('Usado')}</label>
          </div>
        ))}
        {c.notes && <div className="datum"><dt>{t('Notas')}</dt><dd className="notes">{c.notes}</dd></div>}
        {c.tags.length > 0 && <div className="datum"><dt>{t('Etiquetas')}</dt><dd>{c.tags.join(', ')}</dd></div>}
      </dl>
      <footer className="hint">{t('Modificado el {date}', { date: formatDate(d.updatedAt) })}</footer>
      {d.history.length > 0 && (
        <details className="history">
          <summary>{t('Versiones anteriores ({n})', { n: d.history.length })}</summary>
          {d.history.map((h, i) => (
            <div key={`${h.savedAt}-${i}`} className="version">
              <p>{formatDate(h.savedAt)} · {h.title}</p>
              {secret && h.hasSecret && <dl><SecretRow label={t(secret[1])} target={{ id, field: secret[0], version: i }} tick={d.updatedAt} /></dl>}
              <button type="button" className="quiet" onClick={() => void run(async () => { await api.restoreVersion(id, i); await onChanged() }, 'Versión restaurada')}>{t('Restaurar esta versión')}</button>
            </div>
          ))}
        </details>
      )}
    </article>
  )
}
