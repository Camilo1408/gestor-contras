# Security

[Español](../../SECURITY.md) · **English**

**Bóveda has not had an external audit.** It uses libsodium primitives, but the format, key handling and syncing are its own design. Do not use it as the only manager for important data.

## Reporting a flaw

Do not open a public issue. Use [“Report a vulnerability”](https://github.com/Camilo1408/gestor-contras/security/advisories/new), which is private. Describe the problem and how to reproduce it **with made-up data**; do not send real vaults or passwords. This is a personal project: there are no guaranteed response times or rewards.

Only the latest version on `main` is fixed.

## What it tries to protect

- A stolen file, from the disk or the cloud, against anyone without the password.
- Tampering with the file: any change prevents it from opening.
- Slips: locking when idle, on suspend and when Windows locks; clearing the clipboard and keeping it out of the Windows history.
- The interface: isolated, without Node access, without network and with a strict content policy.

## What it does not protect

- **Malware on the computer** while the vault is open, or that captures the password as you type it.
- **Memory.** The key is wiped on locking, but JavaScript cannot guarantee that already decrypted text disappears.
- **Passwords leaked in the past:** old backups still open with the password of that time.
- **An old cloud copy** is not detected as such; merging it does not lose newer local changes.
- **The installer** is not digitally signed. GitHub builds it from the public code and you can [verify where it came from](../NOTAS-VERSION.md). The app does not update itself: check for new versions.
- **2FA next to the password:** convenient, but it reduces the separation between the two factors.
