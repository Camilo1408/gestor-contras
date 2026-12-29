import koffi from 'koffi'
import { VaultError } from '../core/errors'

const user32 = koffi.load('user32.dll')
const kernel32 = koffi.load('kernel32.dll')
const OpenClipboard = user32.func('bool __stdcall OpenClipboard(intptr_t hwnd)')
const CloseClipboard = user32.func('bool __stdcall CloseClipboard()')
const EmptyClipboard = user32.func('bool __stdcall EmptyClipboard()')
const SetClipboardData = user32.func('void* __stdcall SetClipboardData(uint32_t format, void* mem)')
const RegisterClipboardFormat = user32.func('uint32_t __stdcall RegisterClipboardFormatW(str16 name)')
const SequenceNumber = user32.func('uint32_t __stdcall GetClipboardSequenceNumber()')
const GlobalAlloc = kernel32.func('void* __stdcall GlobalAlloc(uint32_t flags, size_t bytes)')
const GlobalLock = kernel32.func('void* __stdcall GlobalLock(void* mem)')
const GlobalUnlock = kernel32.func('bool __stdcall GlobalUnlock(void* mem)')
const GlobalFree = kernel32.func('void* __stdcall GlobalFree(void* mem)')

const CF_UNICODETEXT = 13
const GMEM_MOVEABLE = 2

async function withClipboard(hwnd: bigint, fn: () => void) {
  for (let i = 0; !OpenClipboard(hwnd); i++) {
    // Otra aplicación lo tiene abierto un instante.
    if (i >= 10) throw new VaultError('io', 'El portapapeles está ocupado. Inténtalo de nuevo.')
    await new Promise((r) => setTimeout(r, 30))
  }
  try { fn() } finally { CloseClipboard() }
}

function put(format: number, data: Buffer) {
  const mem = GlobalAlloc(GMEM_MOVEABLE, data.length)
  const ptr = mem && GlobalLock(mem)
  if (!ptr) throw new VaultError('io', 'No se pudo usar el portapapeles.')
  koffi.encode(ptr, koffi.array('uint8_t', data.length), data)
  GlobalUnlock(mem)
  if (!SetClipboardData(format, mem)) {
    GlobalFree(mem)
    throw new VaultError('io', 'No se pudo usar el portapapeles.')
  }
}

/** Copia texto fuera del historial (Win+V) y de la sincronización de Windows, y lo borra pasado un tiempo. */
export class SecretClipboard {
  private timer: NodeJS.Timeout | null = null
  private sequence: number | null = null

  constructor(private readonly hwnd: () => bigint, private readonly seconds: () => number) {}

  async copy(text: string) {
    await withClipboard(this.hwnd(), () => {
      EmptyClipboard()
      const off = Buffer.alloc(4)
      put(RegisterClipboardFormat('ExcludeClipboardContentFromMonitorProcessing'), off)
      put(RegisterClipboardFormat('CanIncludeInClipboardHistory'), off)
      put(RegisterClipboardFormat('CanUploadToCloudClipboard'), off)
      const data = Buffer.from(`${text}\0`, 'utf16le')
      put(CF_UNICODETEXT, data)
      data.fill(0)
    })
    this.sequence = SequenceNumber()
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.clear().catch(() => {}), this.seconds() * 1000)
  }

  /** Solo borra si el portapapeles sigue teniendo lo que copió la app. */
  async clear() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const mine = this.sequence !== null && SequenceNumber() === this.sequence
    this.sequence = null
    if (mine) await withClipboard(this.hwnd(), () => { EmptyClipboard() })
  }
}
