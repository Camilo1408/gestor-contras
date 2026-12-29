import { t } from './i18n'
import type { Api, AppEvent, Reply } from '../../shared/api'

declare global {
  interface Window {
    boveda: {
      call(method: string, args: unknown[]): Promise<Reply>
      onEvent(listener: (event: AppEvent) => void): () => void
    }
  }
}

export class ApiError extends Error {
  constructor(readonly code: string, message: string) { super(message) }
}

export const api = new Proxy({} as Api, {
  get: (_t, method: string) => async (...args: unknown[]) => {
    const r = await window.boveda.call(method, args)
    if (!r.ok) throw new ApiError(r.code, r.message)
    return r.value
  },
})

export const onEvent = (listener: (event: AppEvent) => void) => window.boveda.onEvent(listener)
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : t('Algo salió mal.'))
