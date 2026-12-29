# Formato del archivo

**Español** · [English](en/FORMAT.md)

`boveda.vault` es un JSON con una cabecera legible y el contenido cifrado. [`scripts/open-copy.mjs`](../scripts/open-copy.mjs) lo lee sin usar el código de la app y sirve de implementación de referencia.

| Campo | Contenido |
|---|---|
| `format`, `version` | `"boveda"`, `1` |
| `vaultId` | Identificador de la bóveda; no cambia |
| `keyId`, `keyCreatedAt` | Identificador y fecha de la llave actual |
| `kdf` | `argon2id13`, memoria en bytes y pasadas |
| `salt` | 16 bytes |
| `passwordBox` | Llave de la bóveda cifrada con la contraseña maestra |
| `recoveryBox` | Llave de la bóveda cifrada con la clave de recuperación |
| `body` | Contenido cifrado |

Los binarios van en base64. Cada caja es `{ n, c }`: nonce de 24 bytes y texto cifrado con su etiqueta.

## Llaves

1. Una llave aleatoria de 256 bits cifra el contenido.
2. La contraseña maestra, normalizada en NFKC, pasa por Argon2id (256 MiB, 3 pasadas, 1 hilo) y envuelve esa llave.
3. La clave de recuperación son 32 bytes aleatorios, más 2 de comprobación, en base32 de Crockford. Se deriva con BLAKE2b (mensaje `boveda/1/recovery`, con el secreto como clave) y envuelve la misma llave.

Todo se cifra con XChaCha20-Poly1305 y un nonce aleatorio nuevo cada vez.

## Datos autenticados

Son JSON con las claves ordenadas alfabéticamente:

- **Cajas de llaves:** `kind` (`password` o `recovery`) más `format`, `version`, `vaultId`, `keyId`, `keyCreatedAt`, `kdf` y `salt`.
- **Contenido:** `kind: "body"` más toda la cabecera, incluidas ambas cajas.

Cambiar cualquier campo hace que falle la apertura. Al abrir se rechazan parámetros fuera de 64 MiB a 1 GiB y de 2 a 10 pasadas.

## Cambio de contraseña

Genera llave, sal, `keyId` y clave de recuperación nuevos, y vuelve a cifrar el contenido. Las copias anteriores conservan su llave: siguen abriéndose con la contraseña antigua.

## Qué es visible sin la contraseña

La cabecera, el tamaño aproximado del contenido y las fechas del archivo. No se ven títulos, usuarios, direcciones ni número de elementos.
