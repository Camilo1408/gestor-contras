# Cómo contribuir

**Español** · [English](docs/en/CONTRIBUTING.md)

Gracias por tu interés. El proyecto está abierto a la comunidad: si tienes un aporte que mejore la app, lo revisamos y, si encaja, lo implementamos. No hace falta programar; también ayudan las ideas, los errores bien descritos y la documentación. Puedes escribir en español o en inglés.

**Los fallos de seguridad no van en incidencias públicas:** sigue [SECURITY.md](SECURITY.md).

## Proponer una idea

Abre una [incidencia](https://github.com/Camilo1408/gestor-contras/issues/new/choose) y explica el problema que resuelve. Para cambios grandes, hazlo antes de escribir código.

## Enviar código

1. Haz un *fork* y crea una rama.
2. Prepara el entorno:
   ```powershell
   npm ci
   npx install-electron
   npm run dev
   ```
3. Escribe primero una prueba que falle y después el cambio.
4. Comprueba que todo pasa:
   ```powershell
   npm run typecheck
   npm test
   npm run build
   npm run test:e2e
   ```
5. Abre un *pull request* que explique qué cambia y por qué.

## Reglas del proyecto

- **Datos inventados siempre**, en código, pruebas y capturas.
- Nada de criptografía propia: solo primitivas de librerías reconocidas.
- Los cambios en el cifrado, el formato o la sincronización necesitan una explicación detallada y pruebas de archivos dañados. Las bóvedas existentes deben seguir abriéndose.
- La app no se conecta a internet.
- Ningún secreto en registros ni mensajes de error.
- Las dependencias nuevas deben justificarse.
- Interfaz y documentación en español e inglés. [Cómo funcionan los idiomas](docs/ARQUITECTURA.md#idiomas). Si solo conoces uno, dilo en el *pull request* y ayudamos con el otro.

Las capturas se regeneran con `$env:CAPTURAS=1; npx playwright test capturas`. La prueba del portapapeles se omite si tienes algo copiado.

## Publicar una versión (mantenedores)

Cambia la versión con `npm version X.Y.Z --no-git-tag-version`, confirma el cambio y sube la etiqueta `vX.Y.Z`. GitHub compila el instalador y crea un borrador; pruébalo antes de publicarlo.

## Licencia de los aportes

Al enviar un aporte aceptas que se distribuya bajo la [licencia del proyecto](LICENSE.md), que no permite el uso comercial, y confirmas que tienes derecho a compartirlo.
