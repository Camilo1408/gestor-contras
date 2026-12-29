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

[Guía de uso](https://github.com/Camilo1408/gestor-contras/blob/main/docs/USO.md) · [Qué protege y qué no](https://github.com/Camilo1408/gestor-contras/blob/main/SECURITY.md) · Uso no comercial: [licencia](https://github.com/Camilo1408/gestor-contras/blob/main/LICENSE.md)
