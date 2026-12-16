# Auditoría de flujos internos — tour-admin

Fecha: 2026-04-15  
Autor de investigación: haiku-explorer  
Consolidación y priorización: opus-planner  

Alcance: login/sesión, registro público, tours (CRUD/inscripciones/pagos/devoluciones/compras), vagos/guías, transporte/plantillas/calendario/reportes, backups, administración/soft-delete, notificaciones.  
Correcciones de esta auditoría: **fuera de alcance** de la fase actual salvo las ya planificadas (roles dinámicos + fix createSystemUser). Requieren aprobación explícita.

## Resumen ejecutivo

Hay riesgos reales de autorización (finanzas visibles en Firestore para operador), rate-limit de registro solo en memoria, y validaciones de pago solo en cliente. La UX sufre por sesión de 6h sin aviso y errores genéricos. El trabajo de roles dinámicos + `hasPerm` en rules mitiga parte del problema de authz; el resto queda en backlog priorizado.

## Hallazgos priorizados

### Crítico

| ID | Hallazgo | Evidencia | Optimización |
|----|----------|-----------|--------------|
| C1 | Operador puede leer campos financieros en Firestore (strip solo en cliente) | `firestore.rules` tours read para operador; `financialPrivacy.ts` | Filtrar en rules/CF o campos segregados; roles dinámicos con `verFinanzas` |
| C2 | Rate limit de registro público en `Map` en memoria | `registroLinkHttp.ts` / callables | Contador en Firestore con ventana TTL + CAPTCHA tras N fallos |
| C3 | Pagos sin idempotencia ni validación de saldo en servidor | UI + `pagos` rules write admin sin constraints | Callable transaccional con `idempotencyKey` |

### Alto

| ID | Hallazgo | Evidencia | Optimización |
|----|----------|-----------|--------------|
| A1 | Sesión 6h con logout abrupto | `AuthContext.tsx` | Warning a T-10min + extender sesión |
| A2 | PII en claro (DUI, teléfono, email) | triggers / services | Minimizar proyección a guías; cifrado selectivo si compliance lo exige |
| A3 | Backups/restore sin verificación de operación ni snapshot pre-restore | `createBackup` / `restoreBackup` | Poll operación DONE + snapshot automático |
| A4 | Claims/roles frágiles en callables y Storage | `createSystemUser`, `assertAdmin`, `storage.rules` | Authz Firestore (en curso) |
| A5 | Billing deshabilitado | MCP environment | Activar Blaze antes de depender de Functions |

### Medio

| ID | Hallazgo | Evidencia | Optimización |
|----|----------|-----------|--------------|
| M1 | Errores `functions/internal` genéricos en UI | `serviceErrors.ts` | Mapear códigos frecuentes a mensajes accionables |
| M2 | Soft delete / listados sin feedback claro en algunos catálogos | Admin sections | Toasts + empty states consistentes |
| M3 | Guía lee todo `transporte` | `firestore.rules` | Acotar por tours asignados si el modelo lo permite |
| M4 | PDFs con datos sin escape defensivo | `pdf.utils` / report builder | Sanitizar strings antes de layout |

### Bajo

| ID | Hallazgo | Optimización |
|----|----------|--------------|
| B1 | Confirmaciones destructivas inconsistentes | Unificar `ConfirmDialog` |
| B2 | Flujos de pago con muchos pasos | Wizard corto + resumen de saldo |

## Fricciones UX por flujo

1. **Login:** mensajes claros para dominio no autorizado; falta recuperación si el perfil no existe.
2. **Registro público:** pasos OK; fallos de rate-limit poco explicados.
3. **Tours:** operador ve UI sin finanzas pero datos crudos siguen en red; guías read-only confuso en paneles mixtos.
4. **Crear usuario:** invitación por defecto + solo Google → alta probabilidad de “falló” con doc creado.
5. **Backups:** keyword `RESTAURAR` sin preview de integridad.
6. **Admin catálogos:** muchos tabs; roles deberían vivir en página dedicada (en curso).

## Top 10 backlog (post fase roles)

1. Activar Blaze y verificar despliegue de Functions.
2. Terminar authz dinámica en rules/callables (esta fase).
3. Callable de pagos idempotente.
4. Rate limit persistente en registro.
5. Warning de sesión.
6. Verificar operación de backup + snapshot pre-restore.
7. Proyección de PII para guías.
8. Mensajes de error de Functions más específicos.
9. Tests de rules con emulador en CI.
10. Sanitización defensiva en PDFs.

## Criterio de cierre de esta tarea

Informe entregado y priorizado. **No** se implementan fixes de auditoría en esta fase salvo los del plan de roles/usuarios.
