import { logger } from "firebase-functions";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { FieldValue } from "firebase-admin/firestore";
import { assertActiveUserWithPermission, mapRoleDocument, type AuthorizedCaller } from "../shared/authorization";
import {
  DEFAULT_ROLE_RECORDS,
  PERMISSION_ACTIONS,
  PERMISSION_RESOURCES,
  roleHasPermission,
  type PermissionAction,
  type PermissionResource,
  type RolePermissionMap,
} from "../shared/defaultRoles";
import { adminDb } from "../shared/firebaseAdmin";
import {
  assertCallerIsAdmin,
  assertFinanceWithinCallerGrant,
  assertPermissionsWithinCallerGrant,
  assertRoleWithinCallerGrant,
  isAdminRoleId,
} from "../shared/roleGrant";

const ROLE_ID_PATTERN = /^[a-z][a-z0-9_-]{1,62}$/;

interface SaveRolePayload {
  id?: string;
  nombre?: string;
  descripcion?: string;
  restringeToursAsignados?: boolean;
  verFinanzas?: boolean;
  activo?: boolean;
  permisos?: Partial<Record<PermissionResource, Partial<Record<PermissionAction, boolean>>>>;
}

function normalizePermisos(
  input: SaveRolePayload["permisos"],
): RolePermissionMap {
  const result = {} as RolePermissionMap;
  for (const resource of PERMISSION_RESOURCES) {
    const source = input?.[resource] ?? {};
    result[resource] = {
      view: source.view === true,
      create: source.create === true,
      update: source.update === true,
      delete: source.delete === true,
    };
    const entry = result[resource];
    const hasMutation =
      entry.create === true || entry.update === true || entry.delete === true;
    if (hasMutation && entry.view !== true) {
      throw new HttpsError(
        "invalid-argument",
        `El recurso "${resource}" requiere view si tiene create/update/delete.`,
      );
    }
  }
  return result;
}

function assertNotEditingOwnRole(callerRoleId: string, targetRoleId: string): void {
  if (callerRoleId !== targetRoleId) {
    return;
  }
  throw new HttpsError("failed-precondition", "No puedes modificar el rol que tienes asignado.");
}

function assertScopeRestrictionNotRemoved(
  caller: AuthorizedCaller,
  existing: Record<string, unknown> | undefined,
  requestedRestriction: boolean,
): void {
  const isRemovingRestriction = existing?.restringeToursAsignados === true && !requestedRestriction;
  const isRestrictedCreatingUnrestricted = caller.role.restringeToursAsignados && !requestedRestriction;
  if (isRemovingRestriction || isRestrictedCreatingUnrestricted) {
    assertCallerIsAdmin(caller);
  }
}

function ensureAdminLockoutProtection(
  roleId: string,
  esSistema: boolean,
  permisos: RolePermissionMap,
  isActive: boolean,
): void {
  if (!(esSistema && roleId === "admin")) {
    return;
  }
  if (!isActive) {
    throw new HttpsError("failed-precondition", "El rol admin no puede desactivarse.");
  }
  for (const action of PERMISSION_ACTIONS) {
    if (permisos.roles[action] !== true) {
      throw new HttpsError(
        "failed-precondition",
        'El rol admin no puede perder acceso completo a "roles".',
      );
    }
  }
  if (permisos.usuarios.view !== true) {
    throw new HttpsError(
      "failed-precondition",
      'El rol admin debe conservar view sobre "usuarios".',
    );
  }
}

async function writeAudit(input: {
  usuarioId: string;
  usuarioEmail: string;
  accion: string;
  entidad: string;
  entidadId: string;
  detalle: Record<string, unknown>;
}): Promise<void> {
  await adminDb.collection("auditoria").add({
    usuarioId: input.usuarioId,
    usuarioEmail: input.usuarioEmail,
    accion: input.accion,
    entidad: input.entidad,
    entidadId: input.entidadId,
    detalle: JSON.stringify(input.detalle),
    timestamp: FieldValue.serverTimestamp(),
  });
}

export async function saveRoleHandler(request: CallableRequest): Promise<{ id: string }> {
  const caller = await assertActiveUserWithPermission(request, "roles", "update");
  const { uid } = caller;
  const payload = (request.data ?? {}) as SaveRolePayload;
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim() : "";
  const descripcion = typeof payload.descripcion === "string" ? payload.descripcion.trim() : "";
  if (nombre.length < 2) {
    throw new HttpsError("invalid-argument", "El nombre del rol es obligatorio.");
  }

  const existingId = typeof payload.id === "string" ? payload.id.trim() : "";
  const roleId =
    existingId ||
    nombre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 63);

  if (!ROLE_ID_PATTERN.test(roleId)) {
    throw new HttpsError("invalid-argument", "Id de rol inválido.");
  }
  assertNotEditingOwnRole(caller.roleId, roleId);

  const existingSnap = await adminDb.collection("roles").doc(roleId).get();
  const existing = existingSnap.data();
  const esSistema = Boolean(existing?.esSistema);
  if (existingSnap.exists && esSistema && existingId !== roleId) {
    throw new HttpsError("failed-precondition", "No se puede renombrar el id de un rol de sistema.");
  }

  const permisos = normalizePermisos(payload.permisos);
  ensureAdminLockoutProtection(roleId, esSistema || roleId === "admin", permisos, payload.activo !== false);
  assertPermissionsWithinCallerGrant(caller.role, permisos);
  assertFinanceWithinCallerGrant(caller.role, Boolean(payload.verFinanzas));
  assertScopeRestrictionNotRemoved(caller, existing, Boolean(payload.restringeToursAsignados));
  if (existing) {
    assertRoleWithinCallerGrant(caller, mapRoleDocument(roleId, existing));
  }
  if (isAdminRoleId(roleId)) {
    assertCallerIsAdmin(caller);
  }

  const isCreate = !existingSnap.exists;
  if (isCreate && !roleHasPermission(caller.role, "roles", "create")) {
    throw new HttpsError("permission-denied", "No tienes permisos para realizar esta acción.");
  }

  const doc = {
    nombre,
    descripcion,
    esSistema: esSistema || roleId === "admin" || roleId === "guia" || roleId === "operador",
    restringeToursAsignados: Boolean(payload.restringeToursAsignados),
    verFinanzas: Boolean(payload.verFinanzas),
    permisos,
    activo: payload.activo !== false,
    actualizadoEn: FieldValue.serverTimestamp(),
    ...(isCreate ? { creadoEn: FieldValue.serverTimestamp() } : {}),
  };

  await adminDb.collection("roles").doc(roleId).set(doc, { merge: true });
  await writeAudit({
    usuarioId: uid,
    usuarioEmail: String(request.auth?.token.email ?? ""),
    accion: isCreate ? "role.create" : "role.update",
    entidad: "roles",
    entidadId: roleId,
    detalle: { nombre, verFinanzas: doc.verFinanzas },
  });
  logger.info("saveRole ok", { roleId, isCreate, uid });
  return { id: roleId };
}

export const saveRole = onCall(saveRoleHandler);

export const deleteRole = onCall(async (request) => {
  const caller = await assertActiveUserWithPermission(request, "roles", "delete");
  const { uid } = caller;
  const roleId = typeof request.data?.id === "string" ? request.data.id.trim() : "";
  if (!ROLE_ID_PATTERN.test(roleId)) {
    throw new HttpsError("invalid-argument", "Id de rol inválido.");
  }
  assertNotEditingOwnRole(caller.roleId, roleId);

  const roleRef = adminDb.collection("roles").doc(roleId);
  await adminDb.runTransaction(async (tx) => {
    const roleSnap = await tx.get(roleRef);
    if (!roleSnap.exists) {
      throw new HttpsError("not-found", "El rol no existe.");
    }
    const roleData = (roleSnap.data() ?? {}) as Record<string, unknown>;
    if (roleData.esSistema) {
      throw new HttpsError("failed-precondition", "No se pueden eliminar roles de sistema.");
    }
    assertRoleWithinCallerGrant(caller, mapRoleDocument(roleId, roleData));

    const assigned = await tx.get(adminDb.collection("usuarios_sistema").where("rol", "==", roleId).limit(1));
    if (!assigned.empty) {
      throw new HttpsError(
        "failed-precondition",
        "El rol tiene usuarios asignados. Reasignalos antes de eliminar.",
      );
    }
    tx.delete(roleRef);
  });

  await writeAudit({
    usuarioId: uid,
    usuarioEmail: String(request.auth?.token.email ?? ""),
    accion: "role.delete",
    entidad: "roles",
    entidadId: roleId,
    detalle: {},
  });
  return { id: roleId, deleted: true };
});

export async function seedDefaultRolesHandler(
  request: CallableRequest,
): Promise<{ created: number; updated: number }> {
  const caller = await assertActiveUserWithPermission(request, "roles", "update");
  assertCallerIsAdmin(caller);
  const { uid } = caller;
  let created = 0;

  for (const role of DEFAULT_ROLE_RECORDS) {
    const ref = adminDb.collection("roles").doc(role.id);
    const snap = await ref.get();
    if (snap.exists) {
      continue;
    }
    await ref.create({
      ...role,
      creadoEn: FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp(),
    });
    created += 1;
  }

  await writeAudit({
    usuarioId: uid,
    usuarioEmail: String(request.auth?.token.email ?? ""),
    accion: "role.seed",
    entidad: "roles",
    entidadId: "defaults",
    detalle: { created },
  });
  logger.info("seedDefaultRoles ok", { created, uid });
  return { created, updated: 0 };
}

export const seedDefaultRoles = onCall(seedDefaultRolesHandler);
