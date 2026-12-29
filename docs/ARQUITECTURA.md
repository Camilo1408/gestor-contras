# Arquitectura

**Español** · [English](en/ARCHITECTURE.md)

```
src/core/      lógica pura, sin Electron: cifrado, formato, modelo, combinación,
               generador, 2FA, CSV, revisión y exportación
src/main/      proceso principal: llaves, archivos, nube, portapapeles, bloqueo e IPC
src/preload/   puente mínimo entre ambos procesos
src/renderer/  interfaz en React
src/shared/    contrato tipado de la API interna, e idiomas en i18n/
scripts/       lector independiente del formato y prueba de la app instalada
```

## Principios

- **La interfaz no tiene las llaves.** Recibe metadatos y pide cada secreto al mostrarlo. Al copiar, el secreto va del proceso principal al portapapeles sin pasar por la interfaz. La excepción es el formulario de edición, que recibe el elemento completo.
- **Toda petición se valida.** `src/main/ipc.ts` comprueba el origen y valida los argumentos con zod.
- **Las escrituras van en cola**, una detrás de otra. Cada una se hace en un temporal, se relee, se descifra y solo entonces reemplaza el archivo.
- **La derivación de llaves** corre en un *worker* para no congelar la ventana.

## Combinación entre equipos

`src/core/merge.ts` combina elemento a elemento:

- Gana `updatedAt` más reciente; en empate decide el contenido, para que ambos equipos elijan lo mismo.
- La versión perdedora pasa al historial del elemento.
- Un borrado deja una marca para que el elemento no reaparezca desde una copia antigua. Una edición posterior al borrado lo conserva.

El resultado no depende del orden en que se combinen las dos copias. Depende de que los relojes de los equipos sean razonables.

## Idiomas

El código está en español y cada texto en español es su propia clave: `t('Guardar')`. `src/shared/i18n/en.ts` tiene las traducciones, y TypeScript rechaza cualquier texto pasado a `t` que falte ahí. Los errores llevan su clave y el proceso principal los traduce antes de enviarlos a la interfaz.

Para añadir un idioma, crea otro diccionario con las mismas claves, regístralo en `src/shared/i18n/index.ts` y añade su nombre en `LanguageSelect`. Los datos de la bóveda nunca se traducen.

## Pruebas

- `tests/unit/`: lógica, vectores publicados de cifrado y 2FA, archivos dañados, traducciones y dos equipos simulados. Si KeePassXC está instalado, también abre con él la exportación.
- `tests/e2e/`: la app real con Playwright, en carpetas temporales. Una recorre las pantallas en inglés buscando textos sin traducir.
- `scripts/smoke-installed.mjs`: la app empaquetada, con los parámetros de cifrado reales y sin conexiones externas.
