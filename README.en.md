# Bóveda

[Español](README.md) · **English**

[![Tests](https://github.com/Camilo1408/gestor-contras/actions/workflows/ci.yml/badge.svg)](https://github.com/Camilo1408/gestor-contras/actions/workflows/ci.yml)

A local password manager for Windows, in Spanish and English. It keeps logins, API keys, links, recovery codes and notes in a single encrypted file, organized by project. It works offline. *Bóveda* is Spanish for “vault”.

> [!WARNING]
> **This is a learning project and has not had a security audit.** For your real passwords, use an established tool such as [KeePassXC](https://keepassxc.org) or [Bitwarden](https://bitwarden.com). Bóveda can export everything to KeePassXC.

![A project with its logins, keys, links and codes](docs/en/screenshots/proyecto.png)

## What it does

- **Five item types:** logins with 2FA, API keys with environment and expiry date, links, recovery codes and notes.
- **Projects:** keep everything for one application in one place.
- **Generator** for passwords and pronounceable phrases.
- **Offline review** of weak passwords, reused passwords and keys about to expire.
- **History** of each item, plus 10 encrypted backups of the file.
- **Import** from CSV and **export** to KeePassXC (encrypted `.kdbx`).
- **Optional cloud copy:** an encrypted copy in a folder that Google Drive, OneDrive or Dropbox already syncs, merging changes between computers.
- **Automatic locking**, and a clipboard that clears itself.
- **Two languages:** Spanish and English. It follows the Windows language, and you can change it in the app.

## Screenshots

| | |
|---|---|
| ![Dark mode](docs/en/screenshots/proyecto-oscuro.png) Dark mode | ![Generator](docs/en/screenshots/generador.png) Generator |
| ![Review](docs/en/screenshots/revision.png) Review | ![Import](docs/en/screenshots/importar.png) Import from CSV |
| ![Settings](docs/en/screenshots/ajustes.png) Settings | ![Vault locked](docs/en/screenshots/bloqueada.png) Vault locked |

All data in the screenshots is made up.

## Install

**[Download the installer](https://github.com/Camilo1408/gestor-contras/releases)** for 64-bit Windows 10 or 11. Windows will show a SmartScreen warning because the installer is not digitally signed. GitHub builds it from this code, and each release explains how to check that. The app does not update itself.

### Build from source

You need [Node.js 24](https://nodejs.org) and Git.

```powershell
git clone https://github.com/Camilo1408/gestor-contras.git
cd gestor-contras
npm ci
npx install-electron
npm run dist
```

The installer is written to `dist/`. To try the app without installing it, use `npm run dev`.

The [user guide](docs/en/USAGE.md) covers first run, the cloud copy, backups and moving to KeePassXC.

## Technology

| Part | Technology |
|---|---|
| Application | [Electron](https://www.electronjs.org), with context isolation and sandboxing |
| Interface | [React](https://react.dev) and custom CSS, with no remote fonts or assets |
| Language and build | TypeScript, [electron-vite](https://electron-vite.org), electron-builder |
| Encryption | [libsodium](https://doc.libsodium.org): Argon2id and XChaCha20-Poly1305 |
| 2FA | [otpauth](https://github.com/hectorm/otpauth) |
| KDBX export | [kdbxweb](https://github.com/keeweb/kdbxweb), [@noble/hashes](https://github.com/paulmillr/noble-hashes) |
| Validation and CSV | [zod](https://zod.dev), [Papa Parse](https://www.papaparse.com) |
| Windows clipboard | [koffi](https://koffi.dev) |
| Tests | [Vitest](https://vitest.dev), [Playwright](https://playwright.dev) |

## Documentation

- [User guide](docs/en/USAGE.md)
- [Architecture](docs/en/ARCHITECTURE.md)
- [File format and encryption](docs/en/FORMAT.md)
- [Security: what it protects, what it does not, and how to report a flaw](docs/en/SECURITY.md)
- [How to contribute](docs/en/CONTRIBUTING.md)

## Contributing

The project is open to the community. If you have something that would improve the app, whether an idea, a fix, documentation or code, open an issue or a pull request: **we review it and, if it fits, we implement it.** Security review is what helps most right now. Start with [the contribution guide](docs/en/CONTRIBUTING.md).

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md). In short, and without replacing the text:

- **You may** use, study, modify and share the code for noncommercial purposes, keeping the license and the copyright notice.
- **You may not** sell it or use it for commercial purposes.

Because it restricts commercial use, it is not an open source license under the OSI definition. This is a **source-available** project with the same spirit of open collaboration. Dependencies keep their own licenses.
