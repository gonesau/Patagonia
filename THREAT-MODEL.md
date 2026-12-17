# Threat model: Patagonia (tour-admin)
<!-- threat-model-format: 1 -->

## System
Patagonia (`tour-admin`) is an operational, financial, and logistics administration system for an adventure-tour operator. It consists of a React/TypeScript SPA (`tour-admin/src`) hosted on Firebase Hosting (`soyvago` in `tour-admin/firebase.json`), backed by Firebase Authentication, Cloud Firestore, Firebase Storage, and Node.js 22 Cloud Functions (`tour-admin/functions/src`) integrating with Google Drive/Calendar/Gmail APIs.
It is operated by internal staff with dynamic RBAC roles defined in `roles/{roleId}` (built-in `admin`, `guia`, `operador`, plus custom roles) and exposes a public self-registration flow (`/registro/:token`) for tour participants via single-use invitation links.
Test files (`*.test.*`), maintenance/migration scripts (`tour-admin/scripts/**`), and local `.env` files do not ship to production `(assumed)`.

## Principals
- P1 Public participant (unauthenticated): Any internet user with a `/registro/:token` link or calling public Cloud Functions (`invoker: "public"`). Controls: URL `token`, `identificador` (DUI/email), `identificadorSecundario`, and registration form fields (`DatosAltaPublica`). Trusted for: nothing.
- P2 Operador: Authenticated internal user with `rol == "operador"` (or a custom non-admin, non-restricted role) and `activo == true`. Controls: authenticated UI actions on tours and calendar. Trusted for: reading tours, inscriptions, guides, and catalogs (without `verFinanzas`).
- P3 Guia: Authenticated internal user with `rol == "guia"` (or a custom role with `restringeToursAsignados == true`), `activo == true`, and optional `guiaId`. Controls: authenticated UI actions on assigned tours, `vagos`, and `transporte`. Trusted for: reading assigned tours/inscriptions/notifications and managing participants/transport within operational scope (without `verFinanzas`).
- P4 Admin: Authenticated internal user with `rol == "admin"` (or a custom role granted administrative permissions in `roles/{roleId}`) and `activo == true`. Controls: all administrative UI, role management, user provisioning, backups/restores, registration link management, configuration, and Google Drive/email triggers. Trusted for: full tenant administration.
- P5 Cloud Functions & Triggers (server-side): Privileged Firebase Admin SDK execution (`functions/src/**`). Controls: custom claims synchronization, scheduled reminders, backups, and `registro_links` persistence.

## Assets
- A1 Participant PII & documents: Names, emails, DUIs, phone numbers, emergency contacts, and payment receipts (`vagos`, `inscripciones`, `comprobantes`).
- A2 Financial & operational records: Payments (`pagos`), refunds (`devoluciones`), purchases (`compras`), tour capacity/pricing, and backups (`backups`).
- A3 Identity & access control state: `usuarios_sistema` roles/active flags, dynamic RBAC definitions (`roles/{roleId}`), Firebase Auth custom claims (`rol`, `guiaId`), and `registro_links` tokens.
- A4 External Google Workspace integrations: Google Drive folders/files, Gmail/email sending, and Google Calendar events via service/OAuth credentials.

## Wanted
- W1 Unauthenticated privilege escalation, PII disclosure, or fraudulent inscription/identity linking via public registration endpoints `(assumed)`. Where: S1, S2. Why: P1 reaches public callables and can target A1/A3.
- W2 Cross-role or cross-scope authorization bypass in Firestore/Storage rules or Cloud Functions (e.g., `guia` or `operador` accessing unassigned tours, financial data, or admin functions) `(assumed)`. Where: S1, S3, S4. Why: P2/P3 must not read or mutate A2/A3 or unassigned A1.
- W3 Tampering with role assignment, custom claims, or backup/restore integrity `(assumed)`. Where: S1, S3. Why: Compromise of A3/A2 grants full system takeover.
- W4 Injection, XSS, or unsafe template/HTML/PDF rendering from user-controlled participant or tour fields `(assumed)`. Where: S1, S4. Why: Attacker-controlled strings in `vagos`, `tours`, or emails could execute script or forge documents.

## Not wanted
(None stated yet by owners — draft pending owner review.)

## Validation
- V1 Every finding must name the principal, the entry point (callable, rule path, or route), the missing or bypassed control, and the concrete affected resource or state change `(assumed)`.
- V2 Rule and logic claims are verified statically against `firestore.rules`, `storage.rules`, `functions/src/**`, and `src/**`; unit tests run via `npm test` in `tour-admin/` and `tour-admin/functions/` `(assumed)`.

## Surfaces
### S1 Cloud Functions (HTTP Callables, Triggers & Schedulers)
- paths: `tour-admin/functions/src/**`
- reached by: P1, P2, P3, P4, P5
- input: Callable `request.data` (tokens, identifiers, user emails/roles, tourId, backupId), `x-forwarded-for` headers, Firestore document snapshots.
- invariants:
  - I1 Privileged callables verify `request.auth`, live `usuarios_sistema/{uid}.activo == true`, an existing active `roles/{roleId}` document (no fallback to default roles), the permission, and, for tour-scoped actions, the tour assignment of restricted roles. Enforced: `tour-admin/functions/src/shared/authorization.ts` `assertActiveUserWithPermission`/`assertTourScope`, used by `crearCarpetaDrive`, `enviarLinkFotos`, `enviarRecordatorioManual`, `registroLinkCallables`, `listarInscripcionesTour`, `restoreBackup` (`backup.update`).
  - I2 Public registration callables apply Firestore-backed rate limiting (per client IP taken from the rightmost valid `X-Forwarded-For` entry, and per link token for `crear`) before processing; `resolver`, `enlazar` and `crear` fail closed. Linking an existing traveler requires DUI and email together and returns one generic error; existing fields are never overwritten; tours that are cancelled, deleted or started reject registration. Enforced: `tour-admin/functions/src/http/registroLinkHttp.ts` `exigirRateLimit`, `tour-admin/functions/src/registro/registroRateLimiter.ts`, `registroLinkCore.ts`, `firestoreRegistroRepositorio.ts`.
  - I11 Role and user privilege changes cannot exceed the caller's own grant: assigning `admin`, granting `verFinanzas`, or editing the caller's own role is rejected; reactivated or deactivated users get tokens revoked and Auth disabled. Enforced: `tour-admin/functions/src/shared/roleGrant.ts`, `createSystemUser.ts`, `rolesCallables.ts`, `triggers/onUsuarioSistemaWrite.ts`, `triggers/onRolWrite.ts`.
  - I12 Outbound email never interpolates unescaped participant data and never lets CR/LF reach headers or MIME boundaries. Enforced: `tour-admin/functions/src/shared/emailService.ts`, `shared/htmlEscape.ts`.
  - I13 Backup restore excludes `usuarios_sistema`, `roles` and `registro_links`. Public Drive folders are created atomically and their public permission is revoked after the tour end plus the retention period. Enforced: `shared/backupConfig.ts`, `drive/ensureTourDriveFolder.ts`, `scheduled/revocarDriveVencido.ts`.
  - I3 User roles and `guiaId` in Firebase Auth custom claims are synchronized exclusively from `usuarios_sistema/{userId}` and cleared if `activo` is false or `rol` is empty. Enforced: `tour-admin/functions/src/triggers/onUsuarioSistemaWrite.ts` `onUsuarioSistemaWrite`.
- sinks: Firebase Auth user/claim mutations, Firestore Admin writes, GCS backup/restore operations, Google Drive/Gmail API calls.

### S2 Public Registration & Auth Frontend
- paths: `tour-admin/src/pages/registro/**`, `tour-admin/src/pages/auth/**`, `tour-admin/src/services/registroLinkService.ts`
- reached by: P1, P2, P3, P4
- input: URL `:token`, login credentials, participant registration form inputs.
- invariants:
  - I4 Public registration route `/registro/:token` is separated from `ProtectedRoute` and interacts with `registro_links` only through Cloud Functions (direct Firestore access to `registro_links` is denied). Enforced: `tour-admin/src/router/AppRouter.tsx`, `tour-admin/firestore.rules` (`match /registro_links/{linkId}`).
- sinks: Cloud Function invocations, DOM rendering, browser session state.

### S3 Firestore & Storage Security Rules
- paths: `tour-admin/firestore.rules`, `tour-admin/storage.rules`
- reached by: P1, P2, P3, P4
- input: Direct client SDK reads/writes/uploads and document paths/fields.
- invariants:
  - I5 `isActiveUser()` requires an active user pointing to an existing, non-disabled `roles/{rol}` document; there is no legacy role-name fallback. Financial resources (`pagos`, `devoluciones`, `comprobantes`, financial fields of `inscripciones`) require `verFinanzas == true`; `backups` and `roles` are never client-writable; every collection uses separate `create`/`update`/`delete` rules; `notificaciones` is append-only; `driveCarpeta`, `driveFolderId`, `driveFolderUrl` and `vagos.guiaIdsConAcceso` are writable only by the Admin SDK. Enforced: `tour-admin/firestore.rules`, `tour-admin/storage.rules`; tested by `tour-admin/rules-tests/**` (`npm run test:rules`).
  - I6 Tour-restricted roles (`restringeToursAsignados == true`) read only assigned tours and assigned notifications, never write inscripciones, read vagos only through `guiaIdsConAcceso`, and never read `transporte` or `inscripciones` directly; non-finance roles get inscripciones through the sanitized allow-list callable `listarInscripcionesTour`. Changing `rol`, `guiaId`, `activo` or deletion markers of a user requires `roles.update`, and only an admin may touch or assign `admin`. Enforced: `tour-admin/firestore.rules` `canReadTour`, `unrestrictedRole`, `match /usuarios_sistema/{userId}`, `functions/src/http/listarInscripcionesTour.ts`.
  - I7 Audit logs (`auditoria/{logId}`) are append-only and entries must match `request.auth.uid`, the token email and `request.time`; the client takes identity from the session. Enforced: `tour-admin/firestore.rules`, `tour-admin/src/services/auditoriaService.ts` `registerAuditLog`.
- sinks: Direct database reads/writes, Storage object reads/uploads.

### S4 Authenticated Admin/Staff SPA & Hosting Config
- paths: `tour-admin/src/**`, `tour-admin/firebase.json`
- reached by: P2, P3, P4
- input: Firestore documents, URL parameters, user form inputs, uploaded files.
- invariants:
  - I8 Client routes enforce authentication and dynamic resource permissions (`usePermissions().can(action, resource)` from `roles/{roleId}`, or optional `roles` list) before rendering protected views. Enforced: `tour-admin/src/router/routeGuards.tsx` `ProtectedRoute`, `tour-admin/src/hooks/usePermissions.ts` `usePermissions`.
  - I9 Firebase Hosting sets CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and HSTS headers. Enforced: `tour-admin/firebase.json`.
- sinks: React DOM, jsPDF report generation (`tour-admin/src/utils/pdf.utils.ts`), Firestore/Storage client services.

### S5 Maintenance, Migration Scripts & CI/CD
- paths: `tour-admin/scripts/**`, `tour-admin/apphosting.yaml`
- reached by: P4 (operators with CLI/repo access) `(assumed)`
- input: Local environment variables, service account credentials, Firestore collections.
- invariants:
  - I10 Migration and maintenance scripts are excluded from Hosting/Functions deployment bundles (`tour-admin/firebase.json`).
- sinks: Privileged Admin SDK batch writes/deletes against Firestore.

## Global invariants
- G1 Unauthenticated requests (`request.auth == null`) have zero direct read/write access to Firestore or Firebase Storage; public participant registration is mediated solely by rate-limited Cloud Functions. Enforced: `tour-admin/firestore.rules`, `tour-admin/storage.rules`, `tour-admin/functions/src/http/registroLinkCallables.ts`.
