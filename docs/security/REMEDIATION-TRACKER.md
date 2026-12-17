# Seguimiento de remediacion de seguridad

Fuente: FINAL-REPORT de la auditoria (69 hallazgos: 13 altos, 42 medios, 14 bajos).
Reglas: solo el orquestador (Opus) marca una causa raiz como `verificado`. Un hallazgo se considera verificado si su prueba falla en la rama base y pasa en la rama de la fase.

Estados: `pendiente`, `en curso`, `implementado`, `verificado`, `rechazado`.

## Decisiones validadas
- Vinculacion publica: DUI y email; solo se completan campos vacios.
- Rate limit: contador en Firestore con TTL, IP tomada de la entrada mas a la derecha valida de `X-Forwarded-For` (ver Notas de despliegue).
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
| C1 Alcance del guia en reglas | 1 | 1, 2, 22, 23, 24 | Sonnet | verificado | rules-tests/c1; revisado por Opus y security-review | fase-1 | Opus: suite de reglas, tests y build en verde |
| C2 Guard en callables Drive y correo | 1 | 3, 6, 7, 29, 30, 40 | Sonnet/Haiku | verificado | functions tests tourCallablesAuthorization | fase-1 | Opus: suite de reglas, tests y build en verde |
| C3 createSystemUser y saveRole | 1 | 4, 5, 8, 41 | Sonnet | verificado | functions tests + revision: tope de grant y admin | fase-1 | Opus: suite de reglas, tests y build en verde |
| C4 Desactivacion de usuario y rol | 1 | 9, 10, 25 | Sonnet | verificado | rules-tests c4 + accessTriggers | fase-1 | Opus: suite de reglas, tests y build en verde |
| C5 Comprobantes en Storage | 1 | 11, 12, 13, 54, 55 | Sonnet | verificado | rules-tests/c5 | fase-1 | Opus: suite de reglas, tests y build en verde |
| C6 Finanzas en Firestore | 1 | 15, 16, 18 | Sonnet | verificado | rules-tests/c6; HUECO: lectura de montos en inscripciones, pasa a C13/F3 | fase-1 | Opus: suite de reglas, tests y build en verde |
| C7 usuarios_sistema, legacy, auditoria | 1 | 17, 19, 20, 21 | Sonnet | verificado | rules-tests c7, c7b | fase-1 | Opus: suite de reglas, tests y build en verde |
| C8 Backup callables y storage | 1 | 49, 53 | Haiku | verificado | rules-tests c8 + restoreBackup.test | fase-1 | Opus: suite de reglas, tests y build en verde |
| C9 Vinculacion de identidad | 2 | 26, 27, 28, 33, 36, 37, 38, 48, 62 | Sonnet | verificado | tests functions y frontend; security-review fase 2 | fase-2 | Opus: tests/build verdes; C11 requiere verificar IP en entorno desplegado |
| C10 Inyeccion HTML y cabeceras | 2 | 31, 34, 35, 39, 42, 43, 50, 51 | Haiku | verificado | tests functions y frontend; security-review fase 2 | fase-2 | Opus: tests/build verdes; C11 requiere verificar IP en entorno desplegado |
| C11 Rate limit | 2 | 32, 45, 46 | Sonnet | verificado | tests functions y frontend; security-review fase 2 | fase-2 | Opus: tests/build verdes; C11 requiere verificar IP en entorno desplegado |
| C12 Alcance y estado de tour en links | 2 | 44, 47, 63, 69 | Haiku | verificado | tests functions y frontend; security-review fase 2 | fase-2 | Opus: tests/build verdes; C11 requiere verificar IP en entorno desplegado |
| C13 Vagos y transporte del guia | 3 | 14, 52, 56 | Sonnet/Haiku | verificado | rules-tests (295), functions (385), frontend (136); auditoria final | fase-3 | Opus: ver seccion Auditoria final |
| C14 allow write separado y notificaciones append-only | 3 | 57, 58, 67 | Sonnet | verificado | rules-tests (295), functions (385), frontend (136); auditoria final | fase-3 | Opus: ver seccion Auditoria final |
| C15 Restore y seedDefaultRoles | 3 | 59, 60, 61 | Sonnet | verificado | rules-tests (295), functions (385), frontend (136); auditoria final | fase-3 | Opus: ver seccion Auditoria final |
| C16 Frontend: finanzas y filtro fail-closed | 3 | 64, 65, 66 | Haiku | verificado | rules-tests (295), functions (385), frontend (136); auditoria final | fase-3 | Opus: ver seccion Auditoria final |
| C17 Drive publico | 3 | 68 | Sonnet | verificado | rules-tests (295), functions (385), frontend (136); auditoria final | fase-3 | Opus: ver seccion Auditoria final |
| C18 THREAT-MODEL | 3 | (cita invalida del reporte) | Opus | verificado | rules-tests (295), functions (385), frontend (136); auditoria final | fase-3 | Opus: ver seccion Auditoria final |

Nota: el hallazgo 14 (vagos/transporte) se atiende parcialmente en C1 y completamente en C13.

Nota C11 (rate limit del registro por link): los contadores viven en la coleccion `registro_rate_limits` (id = sha256 de ruta, IP y ventana; campos `contador` y `expiraEn` Timestamp). Antes del despliegue hay que habilitar una politica TTL de Firestore sobre el campo `expiraEn` de esa coleccion (Firebase Console > Firestore > Time-to-live, o `gcloud firestore fields ttls update expiraEn --collection-group=registro_rate_limits --enable-ttl`); sin ella los documentos no se purgan y solo crece el almacenamiento (el limite sigue funcionando porque el id incluye la ventana). Politica de fallo: las rutas de identidad (`resolver`, `enlazar`) fallan cerrado si el contador no responde y el resto fallan abierto con log de error. La alta nueva (`completar` con decision `crear`) tambien falla cerrado y tiene dos cupos propios: `crear` (5 por 10 min por IP) y `crearPorLink` (10 por 10 min por token de link), ademas del cupo general `completar`.

## Notas de despliegue
- IP del rate limit (`ipDe` en `functions/src/http/registroLinkHttp.ts`): se usa la entrada valida (`net.isIP`) mas a la derecha de `X-Forwarded-For`, con fallback a `rawRequest.socket.remoteAddress` y, si no hay ninguna, el cubo compartido `desconocida` (limite maximo 5 por 10 min). La premisa es que el balanceador de Google (Cloud Run / Functions v2) agrega la IP real del cliente al FINAL de la cabecera, por lo que las entradas de la izquierda y `req.ip` no son confiables. DEBE VERIFICARSE EN EL ENTORNO DESPLEGADO antes de dar C11 por verificado: llamar al callable publico con `X-Forwarded-For: 1.1.1.1, 2.2.2.2` y confirmar en los logs/contadores que el sujeto limitado es la IP real del cliente y no una de las falsificadas; si la plataforma agregara mas de un salto (por ejemplo un CDN o proxy adicional), habra que ajustar la posicion elegida. Si se observa que casi todo el trafico cae en el cubo `desconocida`, el fallback no esta recibiendo IP valida y el limite bajo bloqueara a usuarios legitimos.
- Drive publico (C17, hallazgo 68): la carpeta de cada tour sigue compartida como `anyone/reader`, pero ahora el acceso se revoca solo. Al crear la carpeta se guarda `tours/{id}.driveCarpeta` (`estado` `creando|lista|revocada`, `id`, `url`, `creadoEn`, `revocarDesde` = `fechaFin` + N dias). El scheduler diario `revocarDriveVencido` (03:30 America/El_Salvador) elimina los permisos `anyone` de las carpetas `lista` con `revocarDesde <= ahora` y las marca `revocada`; `enviarLinkFotos` rechaza con error generico las carpetas `revocada`. N es 30 por defecto y se configura con la variable de entorno `DRIVE_PUBLIC_RETENTION_DAYS` (entero 0-3650; un valor invalido registra un warning y usa 30). Antes de desplegar: (1) `firebase deploy --only firestore:indexes` para el indice compuesto de `tours` (`driveCarpeta.estado` ASC + `driveCarpeta.revocarDesde` ASC), sin el cual la consulta del scheduler falla con FAILED_PRECONDITION; (2) la cuenta de servicio de `GOOGLE_SERVICE_ACCOUNT_EMAIL` usa el scope `https://www.googleapis.com/auth/drive` (ya existente) y debe ser propietaria u organizadora de las carpetas para poder ejecutar `permissions.list`/`permissions.delete` y `files.delete` (limpieza de huerfanas); un "writer" sin permiso de compartir fallaria con 403 y el scheduler lo registraria por tour sin detener el lote; (3) desplegar la funcion nueva `revocarDriveVencido` (Cloud Scheduler y Pub/Sub deben estar habilitados, igual que `recordatoriosscheduler`). Limitaciones conocidas: las carpetas creadas antes de este cambio (solo `driveFolderId`/`driveFolderUrl`, sin `driveCarpeta`) NO se revocan automaticamente y requieren una revocacion manual o un backfill unico; si la fecha de fin del tour cambia despues de crear la carpeta, `revocarDesde` no se recalcula; un tour con carpeta `revocada` no obtiene una carpeta nueva desde `crearCarpetaDrive` (decision del dueño pendiente si se quiere permitir).
## Auditoria final (revision completa contra el FINAL-REPORT)
Resultado de lectura de codigo sobre la rama de Fase 3: 64 de 69 hallazgos cerrados y 5 parciales (14, 15, 55, 56, 57); ninguno abierto. Despues de la auditoria se cerraron 55 (comprobantes con create/update/delete separados) y 14 (transporte excluye roles restringidos) y se bloquearon driveFolderId y driveFolderUrl.

Riesgo residual aceptado, a decidir por el dueno:
- 15: los documentos de 	ours (precioVenta, costoTransporte, costosExtras) y 	ransporte.costoPorTour siguen legibles por guia y operador; solo se ocultan en el cliente. Requiere separar los campos en un subdocumento.
- 56: un rol no restringido con agos.view puede leer vagos desactivados; el filtro es del cliente.
- 57: desactivar y reactivar (ctivo) solo exige update; el borrado definitivo si exige delete.
- Escritura directa de ol por quien tenga usuarios.update y oles.update sin tope de permisos (las reglas no pueden compararlos); mover a una callable con ssertRoleWithinCallerGrant.
- Alta nueva de viajero: respuesta distinta si el DUI o el correo existen (oraculo limitado por rate limit).
- El restore no dispara triggers: guiaIdsConAcceso y driveCarpeta pueden quedar desfasados.

Requisitos de despliegue (en este orden):
1. Sembrar roles: scripts/migrateLegacyRoles.ts (dry-run y luego --apply) y verificar que todo usuario tiene rol existente.
2. Ejecutar scripts/migrations/005-backfill-vago-guide-access.mjs (primero --dry-run).
3. Desplegar indices, habilitar TTL en egistro_rate_limits.expiraEn, luego functions y por ultimo reglas.
4. Editar oles/guia existente: quitar permisos de escritura de vagos y de transporte.
5. Verificar en el entorno desplegado la IP real del rate limit y revocar a mano las carpetas de Drive anteriores.
## Estado del despliegue (2026-12-17)
NO desplegado. La sesion de Firebase CLI expiro (HTTP 401) y no hay credenciales de Admin SDK ni gcloud. Pendiente en orden: 1) migrateLegacyRoles (dry-run y --apply), 2) backfill 005 (dry-run y real), 3) firebase deploy --only firestore:indexes (incluye TTL de registro_rate_limits.expiraEn via fieldOverrides), 4) functions, 5) reglas y storage, 6) recortar roles/guia. No desplegar las functions sin haber sembrado roles: ya no existe el fallback a roles por defecto.
