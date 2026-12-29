# Guía de uso

**Español** · [English](en/USAGE.md)

> Bóveda no tiene auditoría de seguridad. Lee antes [qué protege y qué no](../SECURITY.md).

## Primer arranque

![Crear la bóveda](capturas/crear.png)

1. Elige una contraseña maestra de 14 caracteres como mínimo. «Sugerir una frase» propone una fácil de pronunciar.
2. Guarda en papel la **clave de recuperación**. Solo se muestra una vez, y quien la tenga junto con el archivo podrá abrir la bóveda.

Si pierdes la contraseña maestra y la clave de recuperación, nadie puede abrir la bóveda.

## Idioma

La app sigue el idioma de Windows: español si está en español e inglés en los demás casos. Cámbialo en la pantalla de entrada o en «Ajustes». El cambio es inmediato y no afecta a tus datos.

## Día a día

- **Añadir** crea un acceso, API key, enlace, lista de códigos o nota.
- Un **proyecto** agrupa elementos de cualquier tipo. Al eliminarlo, sus elementos se conservan sin proyecto.
- **Copiar** pone el dato en el portapapeles y lo borra a los 30 segundos si no has copiado otra cosa.
- **Versiones anteriores**, al final de cada elemento, permite ver y restaurar cambios.

| Atajo | Acción |
|---|---|
| Ctrl+F | Buscar |
| Ctrl+N | Añadir |
| Ctrl+L | Bloquear |

## Importar

Exporta un CSV desde tu navegador y ábrelo en «Importar». Verás una vista previa con los duplicados desmarcados. **Borra el CSV al terminar:** contiene tus contraseñas sin cifrar.

Las pruebas usan el formato de Chrome y Edge. También se reconocen los nombres de columna de Firefox, Bitwarden, 1Password, LastPass y KeePass.

## Copia en la nube

![Ajustes](capturas/ajustes.png)

En «Ajustes», elige una carpeta que ya sincronice Google Drive, OneDrive o Dropbox. La app no se conecta a internet: escribe ahí una copia cifrada y el programa de la nube la sube.

En otro equipo, instala la app, pulsa «Ya tengo una bóveda», elige `boveda.vault` de esa carpeta y activa la misma carpeta en «Ajustes».

- Si editas lo mismo en dos equipos, queda el cambio más reciente y el otro pasa a «Versiones anteriores».
- Una copia dañada o de otra bóveda nunca reemplaza la local.
- Si cambias la contraseña en un equipo, el otro te pedirá la nueva.

## Archivos y copias

| Qué | Dónde |
|---|---|
| Bóveda | `Documentos\Boveda\boveda.vault` |
| 10 versiones anteriores | `Documentos\Boveda\copias\` |
| Ajustes, sin secretos | `%APPDATA%\Boveda\config.json` |

Para restaurar una copia, bloquea la bóveda y pulsa «Restaurar una copia». Si tienes la nube activa, los cambios más recientes que haya en ella volverán a combinarse; desactívala antes si no los quieres. Desinstalar la app no borra la bóveda.

## Pasar a KeePassXC

«Ajustes» → «Exportar a KeePassXC» crea un `.kdbx` cifrado con tu contraseña maestra.

| En Bóveda | En KeePassXC |
|---|---|
| Proyecto | Grupo |
| Tipo y favorito | Etiquetas |
| API key | Variable en «usuario», valor en «contraseña»; servicio y entorno como atributos |
| Códigos de recuperación | Un atributo protegido por código; los gastados llevan «(usado)» |
| 2FA, vencimiento e historial | Sus equivalentes |

Las etiquetas y los nombres de los atributos usan el idioma en que esté la app al exportar. La clave de recuperación de Bóveda no abre el `.kdbx`.
