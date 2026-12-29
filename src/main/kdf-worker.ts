import { parentPort, workerData } from 'node:worker_threads'
import { deriveFromPassword, ready } from '../core/crypto'
import { deriveForKdbx } from '../core/kdbx-kdf'

// Argon2id usa 256 MiB: aquí no congela la ventana y la memoria se libera al terminar.
await ready()
const { password, salt, kdf } = workerData
parentPort!.postMessage(typeof password === 'string' ? deriveFromPassword(password, salt, kdf) : deriveForKdbx(password, salt, kdf))
