# How to contribute

[Español](../../CONTRIBUTING.md) · **English**

Thank you for your interest. The project is open to the community: if you have something that would improve the app, we review it and, if it fits, we implement it. You do not need to code; ideas, well-described bugs and documentation help too. You can write in Spanish or English.

**Security flaws do not go in public issues:** follow [the security policy](SECURITY.md).

## Suggesting an idea

Open an [issue](https://github.com/Camilo1408/gestor-contras/issues/new/choose) and explain the problem it solves. For large changes, do this before writing code.

## Sending code

1. Fork the repository and create a branch.
2. Set up the environment:
   ```powershell
   npm ci
   npx install-electron
   npm run dev
   ```
3. First write a failing test, then the change.
4. Check that everything passes:
   ```powershell
   npm run typecheck
   npm test
   npm run build
   npm run test:e2e
   ```
5. Open a pull request explaining what changes and why.

## Project rules

- **Made-up data always**, in code, tests and screenshots.
- No home-made cryptography: only primitives from recognized libraries.
- Changes to the encryption, the format or syncing need a detailed explanation and damaged-file tests. Existing vaults must keep opening.
- The app does not connect to the internet.
- No secrets in logs or error messages.
- New dependencies must be justified.
- Interface and documentation in Spanish and English. [How languages work](ARCHITECTURE.md#languages). If you only know one of them, say so in the pull request and we will help with the other.

Regenerate the screenshots with `$env:CAPTURAS=1; npx playwright test capturas`. The clipboard test is skipped if you have something copied.

## License of contributions

By sending a contribution you agree that it is distributed under the [project license](../../LICENSE.md), which does not allow commercial use, and you confirm that you have the right to share it.
