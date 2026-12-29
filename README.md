# Bóveda

**Español** · [English](README.en.md)

[![Pruebas](https://github.com/Camilo1408/gestor-contras/actions/workflows/ci.yml/badge.svg)](https://github.com/Camilo1408/gestor-contras/actions/workflows/ci.yml)

Gestor de contraseñas local para Windows, en español e inglés. Guarda accesos, API keys, enlaces, códigos de recuperación y notas en un único archivo cifrado, organizados por proyecto. Funciona sin internet.

> [!WARNING]
> **Es un proyecto de aprendizaje y no ha pasado ninguna auditoría de seguridad.** Para tus contraseñas reales usa una herramienta consolidada, como [KeePassXC](https://keepassxc.org) o [Bitwarden](https://bitwarden.com). Bóveda puede exportar todo a KeePassXC.

![Vista de un proyecto con sus accesos, claves, enlaces y códigos](docs/capturas/proyecto.png)

## Qué hace

- **Cinco tipos de elemento:** accesos con 2FA, API keys con entorno y vencimiento, enlaces, códigos de recuperación y notas.
- **Proyectos:** reúne en un lugar todo lo de una misma aplicación.
- **Generador** de contraseñas y frases pronunciables.
- **Revisión** sin conexión de contraseñas débiles, repetidas y claves por vencer.
- **Historial** de versiones de cada elemento y 10 copias cifradas del archivo.
- **Importación** desde CSV y **exportación** a KeePassXC (`.kdbx` cifrado).
- **Nube opcional:** copia cifrada en una carpeta que ya sincronice Google Drive, OneDrive o Dropbox, con combinación de cambios entre equipos.
- **Bloqueo automático** y portapapeles que se borra solo.
- **Dos idiomas:** español e inglés. Sigue el idioma de Windows y se puede cambiar en la app.

## Capturas

| | |
|---|---|
| ![Modo oscuro](docs/capturas/proyecto-oscuro.png) Modo oscuro | ![Generador](docs/capturas/generador.png) Generador |
| ![Revisión](docs/capturas/revision.png) Revisión | ![Importar](docs/capturas/importar.png) Importar desde CSV |
| ![Ajustes](docs/capturas/ajustes.png) Ajustes | ![Bóveda cerrada](docs/capturas/bloqueada.png) Bóveda cerrada |

Todos los datos de las capturas son inventados.

## Instalar

**[Descargar el instalador](https://github.com/Camilo1408/gestor-contras/releases)** para Windows 10 u 11 de 64 bits. Windows mostrará un aviso de SmartScreen porque no tiene firma digital. Lo compila GitHub desde este código, y cada versión explica cómo comprobarlo. No se actualiza sola.

### Compilar desde el código

Necesitas [Node.js 24](https://nodejs.org) y Git.

```powershell
git clone https://github.com/Camilo1408/gestor-contras.git
cd gestor-contras
npm ci
npx install-electron
npm run dist
```

El instalador queda en `dist/`. Para probar la app sin instalarla, usa `npm run dev`.

La [guía de uso](docs/USO.md) explica el primer arranque, la nube, las copias y el paso a KeePassXC.

## Tecnologías

| Parte | Tecnología |
|---|---|
| Aplicación | [Electron](https://www.electronjs.org), con aislamiento de contexto y sandbox |
| Interfaz | [React](https://react.dev), CSS propio, sin fuentes ni recursos remotos |
| Lenguaje y compilación | TypeScript, [electron-vite](https://electron-vite.org), electron-builder |
| Cifrado | [libsodium](https://doc.libsodium.org): Argon2id y XChaCha20-Poly1305 |
| 2FA | [otpauth](https://github.com/hectorm/otpauth) |
| Exportación KDBX | [kdbxweb](https://github.com/keeweb/kdbxweb), [@noble/hashes](https://github.com/paulmillr/noble-hashes) |
| Validación y CSV | [zod](https://zod.dev), [Papa Parse](https://www.papaparse.com) |
| Portapapeles de Windows | [koffi](https://koffi.dev) |
| Pruebas | [Vitest](https://vitest.dev), [Playwright](https://playwright.dev) |

## Documentación

- [Guía de uso](docs/USO.md)
- [Arquitectura](docs/ARQUITECTURA.md)
- [Formato del archivo y cifrado](docs/FORMATO.md)
- [Seguridad: qué protege, qué no y cómo avisar de un fallo](SECURITY.md)
- [Cómo contribuir](CONTRIBUTING.md)

## Contribuir

El proyecto está abierto a la comunidad. Si tienes un aporte que mejore la app, sea una idea, una corrección, documentación o código, abre una incidencia o un *pull request*: **lo revisamos y, si encaja, lo implementamos.** Lo que más ayuda ahora es la revisión de seguridad. Empieza por [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[PolyForm Noncommercial 1.0.0](LICENSE.md). En resumen, y sin sustituir al texto:

- **Puedes** usar, estudiar, modificar y compartir el código para fines no comerciales, conservando la licencia y el aviso de autoría.
- **No puedes** venderlo ni usarlo con fines comerciales.

Como restringe el uso comercial, no es una licencia de código abierto según la definición de la OSI. Es un proyecto de **código disponible**, con el mismo espíritu de colaboración abierta. Las dependencias conservan sus propias licencias.
