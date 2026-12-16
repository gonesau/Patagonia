# Revisión Opus — roles dinámicos y createSystemUser

Fecha: 2026-04-15  
Veredicto código: **APROBADO con bloqueo de deploy**

## Checklist

- [x] Subagentes en `.cursor/agents/`
- [x] Diagnóstico y auditoría documentados
- [x] Dominio `src/domain/roles` + tests
- [x] `assertPermission` + `createSystemUser` endurecido + tests
- [x] Callables `saveRole` / `deleteRole` / `seedDefaultRoles`
- [x] UI `/roles` + select dinámico en usuarios
- [x] Auth carga `roleDefinition`; rutas por `resource`
- [x] Rules con `hasPerm` + anti-escalada en `usuarios_sistema`
- [x] typecheck / tests frontend (53) / functions (25)
- [x] lint de `src/pages/roles` limpio
- [ ] Deploy (bloqueado: requiere Blaze + confirmación del usuario)

## Deploy (cuando confirmes)

1. Habilitar facturación Blaze en `patagonia-12448`.
2. `firebase deploy --only functions` (incluye `createSystemUser`, roles, authz).
3. Configurar `APP_INVITE_URL` en Functions.
4. Ejecutar callable `seedDefaultRoles` como admin.
5. `firebase deploy --only firestore:rules,storage`.

No desplegar rules antes del seed: el fallback legacy admin cubre el hueco, pero el catálogo debe existir cuanto antes.
