import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'"

/** La recarga en caliente necesita scripts en línea, así que la política se añade al compilar. */
const csp = {
  name: 'csp',
  apply: 'build' as const,
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' as const },
  ],
}

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: { index: 'src/main/index.ts', 'kdf-worker': 'src/main/kdf-worker.ts' },
      },
    },
  },
  preload: {
    build: {
      // Un preload con sandbox debe ser CommonJS y no depender de node_modules.
      externalizeDeps: false,
      rollupOptions: {
        input: { index: 'src/preload/index.ts' },
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: { plugins: [react(), csp] },
})
