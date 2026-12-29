**Español** · [English below](#english)

> [!WARNING]
> **Proyecto de aprendizaje, sin auditoría de seguridad.** Para tus contraseñas reales usa [KeePassXC](https://keepassxc.org) o [Bitwarden](https://bitwarden.com).

**Descarga:** `Boveda-Instalador-*.exe`, para Windows 10 u 11 de 64 bits. No se actualiza sola.

Windows mostrará un aviso de SmartScreen porque el instalador no tiene firma digital. Antes de ejecutarlo, comprueba que lo compiló GitHub desde este repositorio:

```powershell
gh attestation verify (Get-Item .\Boveda-Instalador-*.exe) --repo Camilo1408/gestor-contras
```

Sin la herramienta `gh`, compara la huella con la de `SHA256SUMS.txt`:

```powershell
Get-FileHash .\Boveda-Instalador-*.exe
```

La app está en español e inglés.

[Guía de uso](https://github.com/Camilo1408/gestor-contras/blob/main/docs/USO.md) · [Qué protege y qué no](https://github.com/Camilo1408/gestor-contras/blob/main/SECURITY.md) · Uso no comercial: [licencia](https://github.com/Camilo1408/gestor-contras/blob/main/LICENSE.md)

---

## English

> [!WARNING]
> **A learning project, without a security audit.** For your real passwords use [KeePassXC](https://keepassxc.org) or [Bitwarden](https://bitwarden.com).

**Download:** `Boveda-Instalador-*.exe`, for 64-bit Windows 10 or 11. The app is in Spanish and English, and does not update itself.

Windows will show a SmartScreen warning because the installer is not digitally signed. Before running it, check that GitHub built it from this repository, with the `gh attestation verify` command above, or compare its hash with the one in `SHA256SUMS.txt` using `Get-FileHash`.

[User guide](https://github.com/Camilo1408/gestor-contras/blob/main/docs/en/USAGE.md) · [What it protects and what it does not](https://github.com/Camilo1408/gestor-contras/blob/main/docs/en/SECURITY.md) · Noncommercial use: [license](https://github.com/Camilo1408/gestor-contras/blob/main/LICENSE.md)
