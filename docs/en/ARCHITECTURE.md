# Architecture

[Español](../ARQUITECTURA.md) · **English**

```
src/core/        pure logic, no Electron: encryption, format, model, merging,
                 generator, 2FA, CSV, review and export
src/main/        main process: keys, files, cloud, clipboard, locking and IPC
src/preload/     minimal bridge between the two processes
src/renderer/    React interface
src/shared/      typed contract of the internal API
src/shared/i18n/ languages
scripts/         independent format reader and packaged-app test
```

## Principles

- **The interface does not hold the keys.** It receives metadata and asks for each secret when showing it. When copying, the secret goes from the main process to the clipboard without passing through the interface. The exception is the edit form, which receives the whole item.
- **Every request is validated.** `src/main/ipc.ts` checks the origin and validates the arguments with zod.
- **Writes are queued**, one after another. Each goes to a temporary file, is read back and decrypted, and only then replaces the file.
- **Key derivation** runs in a worker so the window does not freeze.

## Merging between computers

`src/core/merge.ts` merges item by item:

- The most recent `updatedAt` wins; on a tie the content decides, so both computers choose the same one.
- The losing version goes to the item’s history.
- A deletion leaves a marker so the item does not come back from an old copy. An edit made after the deletion keeps the item.

The result does not depend on the order in which the two copies are merged. It does depend on the computers’ clocks being reasonable.

## Languages

The code is written in Spanish, and each Spanish text is its own key: `t('Guardar')`. `src/shared/i18n/en.ts` holds the translations, and TypeScript rejects any text passed to `t` that is missing there. Errors carry their key, and the main process translates them before sending them to the interface.

To add a language, create another dictionary with the same keys, register it in `src/shared/i18n/index.ts` and add its name in `LanguageSelect`. Vault data is never translated.

## Tests

- `tests/unit/`: logic, published encryption and 2FA vectors, damaged files, translations and two simulated computers. If KeePassXC is installed, the export is also opened with it.
- `tests/e2e/`: the real app with Playwright, in temporary folders. One of them walks through the screens in English looking for untranslated text.
- `scripts/smoke-installed.mjs`: the packaged app, with the real encryption parameters and no external connections.
