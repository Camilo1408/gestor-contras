# File format

[Español](../FORMATO.md) · **English**

`boveda.vault` is a JSON file with a readable header and encrypted content. [`scripts/open-copy.mjs`](../../scripts/open-copy.mjs) reads it without using the app’s code and serves as a reference implementation.

| Field | Content |
|---|---|
| `format`, `version` | `"boveda"`, `1` |
| `vaultId` | Vault identifier; it does not change |
| `keyId`, `keyCreatedAt` | Identifier and date of the current key |
| `kdf` | `argon2id13`, memory in bytes and passes |
| `salt` | 16 bytes |
| `passwordBox` | Vault key encrypted with the master password |
| `recoveryBox` | Vault key encrypted with the recovery key |
| `body` | Encrypted content |

Binary values are base64. Each box is `{ n, c }`: a 24-byte nonce and the ciphertext with its tag.

## Keys

1. A random 256-bit key encrypts the content.
2. The master password, normalized to NFKC, goes through Argon2id (256 MiB, 3 passes, 1 thread) and wraps that key.
3. The recovery key is 32 random bytes plus 2 check bytes, in Crockford base32. It is derived with BLAKE2b (message `boveda/1/recovery`, with the secret as the key) and wraps the same key.

Everything is encrypted with XChaCha20-Poly1305 and a new random nonce each time.

## Authenticated data

JSON with alphabetically sorted keys:

- **Key boxes:** `kind` (`password` or `recovery`) plus `format`, `version`, `vaultId`, `keyId`, `keyCreatedAt`, `kdf` and `salt`.
- **Content:** `kind: "body"` plus the whole header, including both boxes.

Changing any field makes opening fail. Parameters outside 64 MiB to 1 GiB and 2 to 10 passes are rejected on opening.

## Changing the password

This generates a new key, salt, `keyId` and recovery key, and re-encrypts the content. Earlier backups keep their key: they still open with the old password.

## What is visible without the password

The header, the approximate size of the content and the file dates. Titles, usernames, addresses and the number of items are not visible.
