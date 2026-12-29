import { Worker } from 'node:worker_threads'
import type { KdfParams } from '../core/crypto'

/** Admite una contraseña o, para KDBX, bytes ya preparados. */
export const deriveInWorker = (password: string | Uint8Array, salt: Uint8Array, kdf: KdfParams) =>
  new Promise<Uint8Array>((resolve, reject) => {
    const worker = new Worker(new URL('./kdf-worker.js', import.meta.url), { workerData: { password, salt, kdf } })
    worker.once('message', (key: Uint8Array) => { resolve(new Uint8Array(key)); void worker.terminate() })
    worker.once('error', () => reject(new Error('No se pudo derivar la llave.')))
    worker.once('exit', () => reject(new Error('No se pudo derivar la llave.')))
  })
