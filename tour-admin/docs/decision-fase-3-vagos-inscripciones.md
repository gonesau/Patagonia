# Decision Fase 3: acceso del guia a vagos e inscripciones

## Contexto

Las reglas de Firestore no pueden hacer joins ni ocultar campos. Dos requisitos de seguridad chocaban con eso:

1. Un guia solo debe leer los viajeros (vagos) inscritos en sus tours asignados (C13).
2. Los roles sin `verFinanzas` no deben ver `montoTotal`, `montoPagado`, `montoCobrado`, `montoDevuelto` ni `estadoPago` de `tours/{id}/inscripciones` (C6).

## Decision A: vagos del guia con campo denormalizado (opcion a)

- `vagos/{id}.guiaIdsConAcceso` (array de ids de guia) lo mantienen las Cloud Functions, nunca el cliente.
  - `onInscripcionEscrita` recalcula el campo del vago cuando una inscripcion se crea, se cancela, se reactiva, se borra o cambia de vago.
  - `onTourGuiasCambiadas` lo recalcula para los vagos inscritos cuando cambia `guiaId` / `guiaIds` de un tour o se borra el tour.
  - El calculo es idempotente: parte de la verdad (inscripciones activas + guias de cada tour) y no escribe si el valor ya es correcto.
- Regla: un rol restringido a tours asignados lee un vago solo si su `guiaId` esta en `resource.data.guiaIdsConAcceso`. Las consultas deben usar `where("guiaIdsConAcceso", "array-contains", guiaId)` con `limit()`; listar la coleccion completa se deniega.
- Los roles restringidos nunca escriben vagos, aunque su documento de rol conserve permisos de escritura (defensa frente a roles ya guardados). Ningun cliente puede crear ni modificar `guiaIdsConAcceso`.
- Se descarto la opcion (b) (callable para toda lectura de vagos) porque obligaba a reescribir todas las pantallas de vagos para un solo rol y duplicaba la logica de busqueda por prefijos.
- Indices: `vagos(guiaIdsConAcceso CONTAINS, activo, creadoEn desc)` y exencion de coleccion de grupo para `inscripciones.vagoId` (la usa el recalculo).
- Datos existentes: ejecutar `scripts/migrations/005-backfill-vago-guide-access.mjs` (via `run-migrations.mjs`, primero con `--dry-run`).

## Decision B: inscripciones sin finanzas via callable

- Reglas: `tours/{id}/inscripciones` solo se lee directamente con `tours.view` + alcance del tour + `verFinanzas`.
- Callable `listarInscripcionesTour` (`tours.view` + `assertTourScope`): devuelve hasta `pageSize` (maximo 500) inscripciones y `hasMore`. Quita los cinco campos financieros salvo que el rol tenga `verFinanzas`.
- Cliente: `inscripcionesService` recibe `{ canViewFinancials }`. Sin finanzas nunca consulta Firestore directo (ni para listar, ni para validar cupo/duplicados al inscribir). `countActivas` cae a la callable si las reglas deniegan el conteo.
- Las escrituras de inscripciones no cambian: los roles sin finanzas pueden crear/cancelar, pero no tocar campos financieros.

## Transporte

El acceso implicito (`isGuia() || isOperador() || isAdmin()`) se elimino. Solo `transporte.view` explicito concede lectura. El rol `guia` por defecto ya no tiene `vagos` de escritura ni `transporte`.

## Alcance de los roles ya guardados

`seedDefaultRoles` nunca sobrescribe roles existentes. Los despliegues con `roles/guia` ya creado conservan sus permisos anteriores hasta editarlos en la pantalla de roles: quitar `transporte.*` y las acciones de escritura de `vagos`. Las reglas ya impiden por si mismas que un rol restringido escriba vagos.

## Limitacion conocida del emulador de Storage

El emulador evalua la subida sobre un objeto existente como `create`, por lo que no se puede probar con el SDK web que `update` sin `create` permite sobrescribir. Las reglas separan `create`, `update` y `delete` segun la documentacion de Firebase.
