# Seguimiento de remediacion de seguridad

Fuente: FINAL-REPORT de la auditoria (69 hallazgos: 13 altos, 42 medios, 14 bajos).
Reglas: solo el orquestador (Opus) marca una causa raiz como `verificado`. Un hallazgo se considera verificado si su prueba falla en la rama base y pasa en la rama de la fase.

Estados: `pendiente`, `en curso`, `implementado`, `verificado`, `rechazado`.

## Decisiones validadas
- Vinculacion publica: DUI y email; solo se completan campos vacios.
- Rate limit: contador en Firestore con TTL, IP de `req.ip`.
- Roles legacy: migracion a `roleId` y luego se elimina el fallback.
- Guia: solo lee vagos de sus tours asignados.
- Finanzas: solo roles con `verFinanzas`.
- Desactivacion: deshabilitar en Auth, revocar tokens y verificar usuario y rol activos.
- Restore: excluye `usuarios_sistema`, `roles` y `registro_links`.
- Drive: revocar link publico al finalizar el tour mas 30 dias.

## Fase 0 - Preparacion (rama security/fase-1-acceso)
| Item | Modelo | Estado | Evidencia |
| --- | --- | --- | --- |
| Tracker | Opus | implementado | este archivo |
| `functions/lib` fuera del repo | Opus | implementado | `git rm --cached`, `.gitignore` |
| Emulador y suite `rules-tests` | Sonnet | pendiente | |
| Script `migrateLegacyRoles` | Sonnet | pendiente | |
| Pruebas que fallan (evidencia "antes") | Sonnet | pendiente | |

## Causas raiz
| Causa | Fase | Hallazgos | Modelo | Estado | Prueba | Commit | Nota de validacion |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C1 Alcance del guia en reglas | 1 | 1, 2, 22, 23, 24 | Sonnet | pendiente | | | |
| C2 Guard en callables Drive y correo | 1 | 3, 6, 7, 29, 30, 40 | Sonnet/Haiku | pendiente | | | |
| C3 createSystemUser y saveRole | 1 | 4, 5, 8, 41 | Sonnet | pendiente | | | |
| C4 Desactivacion de usuario y rol | 1 | 9, 10, 25 | Sonnet | pendiente | | | |
| C5 Comprobantes en Storage | 1 | 11, 12, 13, 54, 55 | Sonnet | pendiente | | | |
| C6 Finanzas en Firestore | 1 | 15, 16, 18 | Sonnet | pendiente | | | |
| C7 usuarios_sistema, legacy, auditoria | 1 | 17, 19, 20, 21 | Sonnet | pendiente | | | |
| C8 Backup callables y storage | 1 | 49, 53 | Haiku | pendiente | | | |
| C9 Vinculacion de identidad | 2 | 26, 27, 28, 33, 36, 37, 38, 48, 62 | Sonnet | pendiente | | | |
| C10 Inyeccion HTML y cabeceras | 2 | 31, 34, 35, 39, 42, 43, 50, 51 | Haiku | pendiente | | | |
| C11 Rate limit | 2 | 32, 45, 46 | Sonnet | pendiente | | | |
| C12 Alcance y estado de tour en links | 2 | 44, 47, 63, 69 | Haiku | pendiente | | | |
| C13 Vagos y transporte del guia | 3 | 14, 52, 56 | Sonnet/Haiku | pendiente | | | |
| C14 allow write separado y notificaciones append-only | 3 | 57, 58, 67 | Sonnet | pendiente | | | |
| C15 Restore y seedDefaultRoles | 3 | 59, 60, 61 | Sonnet | pendiente | | | |
| C16 Frontend: finanzas y filtro fail-closed | 3 | 64, 65, 66 | Haiku | pendiente | | | |
| C17 Drive publico | 3 | 68 | Sonnet | pendiente | | | |
| C18 THREAT-MODEL | 3 | (cita invalida del reporte) | Opus | pendiente | | | |

Nota: el hallazgo 14 (vagos/transporte) se atiende parcialmente en C1 y completamente en C13.
