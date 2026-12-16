import { logger } from "firebase-functions";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { FieldValue } from "firebase-admin/firestore";
import { assertCallablePermission } from "../shared/authorization";
import { DEFAULT_ROLE_RECORDS, type PermissionAction, type PermissionResource, type RolePermissionMap } from "../shared/defaultRoles";
import { adminDb } from "../shared/firebaseAdmin";

const RESOURCES: PermissionResource[] = [
  "dashboard",
  "vagos",
  "guias",
  "transporte",
  "tours",
  "calendario",
  "plantillas",
  "compras",
  "reportes",
  "administracion",
  "configuracion",
  "backup",
  "usuarios",
  "roles",
];

const ACTIONS: PermissionAction[] = ["view", "create", "update", "delete"];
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
  for (const resource of RESOURCES) {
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

function ensureAdminLockoutProtection(
  roleId: string,
  esSistema: boolean,
  permisos: RolePermissionMap,
): void {
  if (!(esSistema && roleId === "admin")) {
    return;
  }
  for (const action of ACTIONS) {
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
  accion: string;
  entidad: string;
  entidadId: string;
  detalle: Record<string, unknown>;
}): Promise<void> {
  await adminDb.collection("auditoria").add({
    ...input,
    creadoEn: FieldValue.serverTimestamp(),
  });
}

export const saveRole = onCall(async (request) => {
  const { uid } = await assertCallablePermission(request, "roles", "update");
  const payload = request.data as SaveRolePayload;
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

  const existingSnap = await adminDb.collection("roles").doc(roleId).get();
  const existing = existingSnap.data();
  const esSistema = Boolean(existing?.esSistema);
  if (existingSnap.exists && esSistema && existingId !== roleId) {
    throw new HttpsError("failed-precondition", "No se puede renombrar el id de un rol de sistema.");
  }

  const permisos = normalizePermisos(payload.permisos);
  ensureAdminLockoutProtection(roleId, esSistema || roleId === "admin", permisos);

  const isCreate = !existingSnap.exists;
  if (isCreate) {
    await assertCallablePermission(request, "roles", "create");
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
    accion: isCreate ? "role.create" : "role.update",
    entidad: "roles",
    entidadId: roleId,
    detalle: { nombre, verFinanzas: doc.verFinanzas },
  });
  logger.info("saveRole ok", { roleId, isCreate, uid });
  return { id: roleId };
});

export const deleteRole = onCall(async (request) => {
  const { uid } = await assertCallablePermission(request, "roles", "delete");
  const roleId = typeof request.data?.id === "string" ? request.data.id.trim() : "";
  if (!roleId) {
    throw new HttpsError("invalid-argument", "id es obligatorio.");
  }

  const roleSnap = await adminDb.collection("roles").doc(roleId).get();
  if (!roleSnap.exists) {
    throw new HttpsError("not-found", "El rol no existe.");
  }
  if (roleSnap.data()?.esSistema) {
    throw new HttpsError("failed-precondition", "No se pueden eliminar roles de sistema.");
  }

  const assigned = await adminDb.collection("usuarios_sistema").where("rol", "==", roleId).limit(1).get();
  if (!assigned.empty) {
    throw new HttpsError(
      "failed-precondition",
      "El rol tiene usuarios asignados. Reasignalos antes de eliminar.",
    );
  }

  await adminDb.collection("roles").doc(roleId).delete();
  await writeAudit({
    usuarioId: uid,
    accion: "role.delete",
    entidad: "roles",
    entidadId: roleId,
    detalle: {},
  });
  return { id: roleId, deleted: true };
});

export const seedDefaultRoles = onCall(async (request) => {
  const { uid } = await assertCallablePermission(request, "roles", "create");
  let created = 0;
  let updated = 0;

  for (const role of DEFAULT_ROLE_RECORDS) {
    const ref = adminDb.collection("roles").doc(role.id);
    const snap = await ref.get();
    if (snap.exists) {
      await ref.set(
        {
          ...role,
          actualizadoEn: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      updated += 1;
    } else {
      await ref.set({
        ...role,
        creadoEn: FieldValue.serverTimestamp(),
        actualizadoEn: FieldValue.serverTimestamp(),
      });
      created += 1;
    }
  }

  await writeAudit({
    usuarioId: uid,
    accion: "role.seed",
    entidad: "roles",
    entidadId: "defaults",
    detalle: { created, updated },
  });
  logger.info("seedDefaultRoles ok", { created, updated, uid });
  return { created, updated };
});
