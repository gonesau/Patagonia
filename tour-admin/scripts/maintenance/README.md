# Mantenimiento

## Limpieza de datos de prueba (`wipe-test-data.mjs`)

Deja vacías las colecciones de operación para empezar con datos reales.

**Se elimina:**

- `tours`, incluyendo sus subcolecciones (`inscripciones` y la antigua `compras`).
- `vagos`, `compras`, `pagos`, `devoluciones`, `notificaciones` y `registro_links`.
- Archivos de Storage bajo `comprobantes/` (solo si se indica el bucket).
- `auditoria`, únicamente con `--incluir-auditoria`.

**Se conserva:** plantillas, usuarios del sistema, guías, transporte, configuración, catálogos y backups.

> Atención: el proyecto no tiene emulador configurado, así que el script trabaja contra **producción**.
> Crea primero un backup desde Administración. Para revertir, usa la restauración de ese backup.

### Requisitos

- Dependencias instaladas en `functions/` (`npm install` dentro de `functions`).
- Credenciales de Firebase Admin: `gcloud auth application-default login`.

### Simulación (por defecto, no borra nada)

```bash
node scripts/maintenance/wipe-test-data.mjs --bucket <nombre-del-bucket>
```

Muestra cuántos registros hay en cada colección.

### Ejecución real

```bash
node scripts/maintenance/wipe-test-data.mjs --bucket <nombre-del-bucket> --confirm patagonia-12448
```

El bucket es el valor de `VITE_FIREBASE_STORAGE_BUCKET` en el `.env`. También se puede pasar con la variable `STORAGE_BUCKET`.
Si no se indica, se limpia Firestore y se omite Storage.
