import { contextBridge, ipcRenderer } from 'electron'

const events = ['locked', 'sync', 'changed']

contextBridge.exposeInMainWorld('boveda', {
  call: (method: string, args: unknown[]) => ipcRenderer.invoke('api', method, args),
  onEvent: (listener: (event: string) => void) => {
    const handler = (_: unknown, event: string) => { if (events.includes(event)) listener(event) }
    ipcRenderer.on('event', handler)
    return () => { ipcRenderer.removeListener('event', handler) }
  },
})
