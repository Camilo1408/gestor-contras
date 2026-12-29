# Seguridad

**Español** · [English](docs/en/SECURITY.md)

**Bóveda no ha pasado ninguna auditoría externa.** Usa primitivas de libsodium, pero el formato, el manejo de llaves y la sincronización son diseño propio. No la uses como único gestor para datos importantes.

## Avisar de un fallo

No abras una incidencia pública. Usa [«Report a vulnerability»](https://github.com/Camilo1408/gestor-contras/security/advisories/new), que es privado. Describe el problema y cómo repetirlo **con datos inventados**; no envíes bóvedas ni contraseñas reales. Es un proyecto personal: no hay plazos de respuesta garantizados ni recompensas.

Solo se corrige la última versión de `main`.

## Qué intenta proteger

- El archivo robado, del disco o de la nube, frente a quien no tenga la contraseña.
- La modificación del archivo: cualquier cambio impide abrirlo.
- Los descuidos: bloqueo por inactividad, al suspender y al bloquear Windows; borrado del portapapeles y exclusión del historial de Windows.
- La interfaz: aislada, sin acceso a Node, sin red y con política de contenido estricta.

## Qué no protege

- **Malware en el equipo** mientras la bóveda está abierta, o que capture la contraseña al escribirla.
- **La memoria.** La llave se borra al bloquear, pero JavaScript no permite garantizar que desaparezcan los textos ya descifrados.
- **Contraseñas filtradas en el pasado:** las copias antiguas siguen abriéndose con la contraseña de entonces.
- **Una copia antigua de la nube** no se detecta como tal; al combinarla no se pierden los cambios locales más recientes.
- **El instalador** no lleva firma digital. Lo compila GitHub desde el código público y se puede [verificar su procedencia](docs/NOTAS-VERSION.md). La app no se actualiza sola: revisa si hay versiones nuevas.
- **2FA junto a la contraseña:** es cómodo, pero reduce la separación entre los dos factores.
