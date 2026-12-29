# User guide

[Español](../USO.md) · **English**

> Bóveda has not had a security audit. First read [what it protects and what it does not](SECURITY.md).

## First run

![Create the vault](screenshots/crear.png)

1. Choose a master password of at least 14 characters. “Suggest a phrase” offers one that is easy to pronounce.
2. Keep the **recovery key** on paper. It is shown only once, and anyone who has it together with the file can open the vault.

If you lose both the master password and the recovery key, nobody can open the vault.

## Language

The app follows the Windows language: Spanish if Windows is in Spanish, English otherwise. Change it on the start screen or in “Settings”. The change is immediate and does not affect your data.

## Everyday use

- **Add** creates a login, API key, link, list of codes or note.
- A **project** groups items of any type. If you delete it, its items are kept without a project.
- **Copy** puts the value on the clipboard and clears it after 30 seconds unless you have copied something else.
- **Previous versions**, at the end of each item, lets you view and restore changes.

| Shortcut | Action |
|---|---|
| Ctrl+F | Search |
| Ctrl+N | Add |
| Ctrl+L | Lock |

## Import

Export a CSV from your browser and open it in “Import”. You will see a preview with duplicates unticked. **Delete the CSV when you finish:** it holds your passwords unencrypted.

The tests use the Chrome and Edge format. Column names from Firefox, Bitwarden, 1Password, LastPass and KeePass are also recognized.

## Cloud copy

![Settings](screenshots/ajustes.png)

In “Settings”, choose a folder that Google Drive, OneDrive or Dropbox already syncs. The app does not connect to the internet: it writes an encrypted copy there and your cloud program uploads it.

On another computer, install the app, choose “I already have a vault”, pick `boveda.vault` from that folder and turn on the same folder in “Settings”.

- If you edit the same item on two computers, the most recent change is kept and the other goes to “Previous versions”.
- A damaged copy, or one from another vault, never replaces the local one.
- If you change the password on one computer, the other will ask for the new one.

## Files and backups

| What | Where |
|---|---|
| Vault | `Documents\Boveda\boveda.vault` |
| 10 previous versions | `Documents\Boveda\copias\` |
| Settings, without secrets | `%APPDATA%\Boveda\config.json` |

To restore a backup, lock the vault and choose “Restore a backup”. If the cloud copy is on, any newer changes in it will be merged back in; turn it off first if you do not want them. Uninstalling the app does not delete the vault.

## Moving to KeePassXC

“Settings” → “Export to KeePassXC” creates a `.kdbx` encrypted with your master password.

| In Bóveda | In KeePassXC |
|---|---|
| Project | Group |
| Type and favorite | Tags |
| API key | Variable as the username, value as the password; service and environment as attributes |
| Recovery codes | One protected attribute per code; used ones are marked “(used)” |
| 2FA, expiry and history | Their equivalents |

Tags and attribute names use the language the app is in when you export. Bóveda’s recovery key does not open the `.kdbx`.
