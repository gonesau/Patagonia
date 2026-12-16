import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { adminDb } from "./firebaseAdmin";
import {
  getDefaultRoleRecord,
  roleHasPermission,
  type PermissionAction,
  type PermissionResource,
  type RoleRecord,
} from "./defaultRoles";

export function assertAuthenticated(request: CallableRequest): string {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para ejecutar esta acción.");
  }
  return request.auth.uid;
}

function mapRoleDocument(id: string, data: Record<string, unknown>): RoleRecord {
  return {
    id,
    nombre: String(data.nombre ?? id),
    descripcion: String(data.descripcion ?? ""),
    esSistema: Boolean(data.esSistema),
    restringeToursAsignados: Boolean(data.restringeToursAsignados),
    verFinanzas: Boolean(data.verFinanzas),
    activo: data.activo !== false,
    permisos: (data.permisos ?? getDefaultRoleRecord(id)?.permisos ?? {}) as RoleRecord["permisos"],
  };
}

export async function loadUserRole(uid: string): Promise<{ roleId: string; role: RoleRecord }> {
  const userSnap = await adminDb.collection("usuarios_sistema").doc(uid).get();
  if (!userSnap.exists) {
    throw new HttpsError("permission-denied", "No tienes un perfil de sistema activo.");
  }
  const userData = userSnap.data() ?? {};
  if (userData.activo !== true) {
    throw new HttpsError("permission-denied", "Tu usuario está desactivado.");
  }
  const roleId = typeof userData.rol === "string" ? userData.rol : "";
  if (!roleId) {
    throw new HttpsError("permission-denied", "Tu usuario no tiene un rol asignado.");
  }

  const roleSnap = await adminDb.collection("roles").doc(roleId).get();
  if (roleSnap.exists) {
    return { roleId, role: mapRoleDocument(roleId, (roleSnap.data() ?? {}) as Record<string, unknown>) };
  }

  const fallback = getDefaultRoleRecord(roleId);
  if (!fallback) {
    throw new HttpsError(
      "failed-precondition",
      "El catálogo de roles no está inicializado. Ejecutá seedDefaultRoles como administrador.",
    );
  }
  return { roleId, role: fallback };
}

export async function assertPermission(
  uid: string,
  resource: PermissionResource,
  action: PermissionAction,
): Promise<{ roleId: string; role: RoleRecord }> {
  const loaded = await loadUserRole(uid);
  if (!roleHasPermission(loaded.role, resource, action)) {
    throw new HttpsError("permission-denied", "No tienes permisos para realizar esta acción.");
  }
  return loaded;
}

export async function assertCallablePermission(
  request: CallableRequest,
  resource: PermissionResource,
  action: PermissionAction,
): Promise<{ uid: string; roleId: string; role: RoleRecord }> {
  const uid = assertAuthenticated(request);
  const loaded = await assertPermission(uid, resource, action);
  return { uid, ...loaded };
}
