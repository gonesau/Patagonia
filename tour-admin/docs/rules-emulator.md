# Cómo probar firestore.rules / storage.rules

Las reglas usan `hasPerm` sobre `roles/{roleId}` con fallback a `usuarios_sistema.rol == "admin"` si el documento de rol aún no existe.

## Emulador (manual)

```bash
cd tour-admin
npx firebase emulators:start --only firestore,auth
```

Luego, con `@firebase/rules-unit-testing` (cuando se agregue al proyecto):

1. Crear usuario Auth de prueba.
2. Escribir `usuarios_sistema/{uid}` con `activo: true`, `rol: "operador"`.
3. Sembrar `roles/operador` con permisos limitados.
4. Assert: lectura de `pagos` denegada; lectura de `tours` permitida.

Hasta tener suite automatizada, validar en Console Rules Playground:

- Admin sin `roles/admin` → sigue pudiendo leer `configuracion` (fallback).
- Admin con `roles/admin` sembrado → `hasPerm` aplica.
- Operador → no lee `usuarios_sistema` ajenos.
