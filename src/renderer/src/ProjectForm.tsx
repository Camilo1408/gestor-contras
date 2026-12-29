import { useState } from 'react'
import type { Project } from '../../core/model'
import { api } from './api'
import { ConfirmButton, Field, submit, useAction } from './ui'

export function ProjectForm({ project, onSaved, onDeleted, onCancel }: {
  project: Project | null; onSaved: (id: string) => void; onDeleted: () => void; onCancel: () => void
}) {
  const { busy, run } = useAction()
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  return (
    <form className="editor" onSubmit={submit(() => void run(async () => onSaved(await api.saveProject(project?.id ?? null, { name, description }))))}>
      <header className="pane-head">
        <h1>{project ? 'Editar proyecto' : 'Nuevo proyecto'}</h1>
        {!project && <p>Reúne en un solo lugar los accesos, claves, enlaces y códigos de una misma aplicación.</p>}
      </header>
      <Field label="Nombre">{(id) => <input id={id} value={name} onChange={(e) => setName(e.target.value)} required autoFocus />}</Field>
      <Field label="Descripción">{(id) => <textarea id={id} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      <div className="row">
        <button className="primary" disabled={busy}>Guardar</button>
        <button type="button" className="quiet" onClick={onCancel}>Cancelar</button>
        {project && <ConfirmButton confirm="Eliminar proyecto" onConfirm={() => void run(async () => { await api.deleteProject(project.id); onDeleted() }, 'Proyecto eliminado')}>Eliminar</ConfirmButton>}
      </div>
      {project && <p className="hint">Al eliminarlo, sus elementos se conservan sin proyecto.</p>}
    </form>
  )
}
