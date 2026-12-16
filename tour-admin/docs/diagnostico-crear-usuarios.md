# Diagnóstico: fallo al crear usuarios del sistema

Fecha: 2026-04-15  
Fuentes: análisis de código + `firebase_get_environment` (MCP). Logs de Cloud Functions no disponibles (API 401).

## Veredicto

La creación de usuarios falla por una combinación de **autorización basada en custom claims frágiles**, **invitación por email-link incompatible con el login actual (solo Google)** y, a nivel de proyecto, **Billing deshabilitado** (`Billing Enabled: No` en el entorno Firebase), lo que impide o limita Cloud Functions Gen2 en producción.

## Causas ordenadas

### 1. Crítico — Proyecto sin Blaze / billing

- Evidencia MCP: `firebase_get_environment` → `Billing Enabled: No`, proyecto `patagonia-12448`.
- Sin plan Blaze, las callables (`createSystemUser`) suelen no desplegarse o no invocarse de forma fiable.
- `functions:list` y Logging API devolvieron error de credenciales; no se pudo confirmar el despliegue desde CLI/MCP.

**Acción:** habilitar facturación Blaze en Firebase Console y redesplegar `functions`.

### 2. Alto — Autorización por `token.rol === "admin"`

- [`functions/src/http/createSystemUser.ts`](../functions/src/http/createSystemUser.ts): exige claim `rol`.
- [`src/auth/authSession.ts`](../src/auth/authSession.ts): permite sesión si `tokenRole === null` (claim aún no sincronizado).
- Resultado: UI trata al usuario como admin (Firestore) pero la callable responde `permission-denied`.
- [`storage.rules`](../storage.rules) también depende del claim → subidas fallan en el mismo escenario.

**Fix planificado:** `assertPermission` leyendo `usuarios_sistema` + `roles` en Firestore (fuente de verdad).

### 3. Alto — Invitación por email link

- UI envía `sendInvitation: true` por defecto.
- `generateSignInWithEmailLink` con fallback `https://patagonia.app/login`.
- La app solo tiene login con Google; no procesa email links.
- Si el envío falla después de escribir el doc, el cliente ve error genérico con usuario a medias.

**Fix planificado:** correo con URL de login Google (`APP_INVITE_URL`); fallo de email → `invitationSent: false` sin abortar la creación.

### 4. Medio — `catch` vacío en `getUserByEmail`

- Oculta errores reales de Auth y fuerza `createUser`, empeorando el diagnóstico.

### 5. Medio — Región / despliegue

- Cliente sin `VITE_FIREBASE_FUNCTIONS_REGION` → default `us-central1`.
- Verificar que la función exista en esa región tras habilitar billing.

## Verificación manual recomendada

1. Firebase Console → Usage and billing → confirmar Blaze.
2. Cloud Functions → existencia de `createSystemUser`.
3. `usuarios_sistema/{uid}` del admin: `activo: true`, `rol: "admin"`.
4. Authentication → custom claims del admin.
5. Reintentar crear usuario con “Enviar invitación” desmarcado.

## Estado del fix de código

Implementado:
- `assertPermission` / `assertCallablePermission` leen `usuarios_sistema` + `roles` (con fallback a defaults).
- Invitación por URL de login Google (`APP_INVITE_URL`); fallo de email no aborta la creación.
- Validación de email, sanitización HTML, logs, `already-exists` si el usuario sistema ya está activo.
- Tests de helpers en `functions/src/http/createSystemUser.test.ts`.

Pendiente operativo (fuera de código): habilitar Blaze, desplegar functions, configurar `APP_INVITE_URL`, ejecutar `seedDefaultRoles`.
