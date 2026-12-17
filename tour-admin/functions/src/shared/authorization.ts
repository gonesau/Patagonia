import { logger } from "firebase-functions";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { adminDb } from "./firebaseAdmin";
import {
  roleHasPermission,
  type PermissionAction,
  type PermissionResource,
  type RoleRecord,
} from "./defaultRoles";

export interface LoadedUserRole {
  roleId: string;
  role: RoleRecord;
  guiaId: string | null;
}

export interface AuthorizedCaller extends LoadedUserRole {
  uid: string;
}

export interface PermissionOptions {
  tourId?: string;
}

const PERMISSION_DENIED_MESSAGE = "No tienes permisos para realizar esta acción.";

function permissionDenied(): HttpsError {
  return new HttpsError("permission-denied", PERMISSION_DENIED_MESSAGE);
}

export function assertAuthenticated(request: CallableRequest): string {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para ejecutar esta acción.");
  }
  return request.auth.uid;
}

export function mapRoleDocument(id: string, data: Record<string, unknown>): RoleRecord {
  return {
    id,
    nombre: String(data.nombre ?? id),
    descripcion: String(data.descripcion ?? ""),
    esSistema: Boolean(data.esSistema),
    restringeToursAsignados: Boolean(data.restringeToursAsignados),
    verFinanzas: Boolean(data.verFinanzas),
    activo: data.activo !== false,
    permisos: (data.permisos ?? {}) as RoleRecord["permisos"],
  };
}

function readGuiaId(userData: Record<string, unknown>): string | null {
  return typeof userData.guiaId === "string" && userData.guiaId.length > 0 ? userData.guiaId : null;
}

export async function loadRoleRecord(roleId: string): Promise<RoleRecord | null> {
  const roleSnap = await adminDb.collection("roles").doc(roleId).get();
  if (!roleSnap.exists) {
    return null;
  }
  return mapRoleDocument(roleId, (roleSnap.data() ?? {}) as Record<string, unknown>);
}

export async function loadUserRole(uid: string): Promise<LoadedUserRole> {
  const userSnap = await adminDb.collection("usuarios_sistema").doc(uid).get();
  if (!userSnap.exists) {
    logger.warn("Authorization denied: missing system profile", { uid });
    throw permissionDenied();
  }
  const userData = (userSnap.data() ?? {}) as Record<string, unknown>;
  if (userData.activo !== true) {
    logger.warn("Authorization denied: inactive user", { uid });
    throw permissionDenied();
  }
  const roleId = typeof userData.rol === "string" ? userData.rol : "";
  if (!roleId) {
    logger.warn("Authorization denied: user without role", { uid });
    throw permissionDenied();
  }

  const roleSnap = await adminDb.collection("roles").doc(roleId).get();
  if (!roleSnap.exists) {
    logger.warn("Authorization denied: role document not found", { uid, roleId });
    throw permissionDenied();
  }
  const role = mapRoleDocument(roleId, (roleSnap.data() ?? {}) as Record<string, unknown>);
  if (!role.activo) {
    logger.warn("Authorization denied: inactive role", { uid, roleId });
    throw permissionDenied();
  }
  return { roleId, role, guiaId: readGuiaId(userData) };
}

export async function assertPermission(
  uid: string,
  resource: PermissionResource,
  action: PermissionAction,
): Promise<LoadedUserRole> {
  const loaded = await loadUserRole(uid);
  if (!roleHasPermission(loaded.role, resource, action)) {
    logger.warn("Authorization denied: missing permission", {
      uid,
      roleId: loaded.roleId,
      resource,
      action,
    });
    throw permissionDenied();
  }
  return loaded;
}

function isTourAssignedToGuide(tourData: Record<string, unknown>, guiaId: string): boolean {
  if (tourData.guiaId === guiaId) {
    return true;
  }
  return Array.isArray(tourData.guiaIds) && tourData.guiaIds.includes(guiaId);
}

export async function assertTourScope(
  caller: { uid: string; role: RoleRecord; guiaId: string | null },
  tourId: string,
): Promise<void> {
  if (!tourId.trim()) {
    throw new HttpsError("invalid-argument", "tourId es obligatorio.");
  }
  if (!caller.role.restringeToursAsignados) {
    return;
  }
  if (!caller.guiaId) {
    logger.warn("Tour scope denied: restricted role without guiaId", { uid: caller.uid, tourId });
    throw permissionDenied();
  }
  const tourSnap = await adminDb.collection("tours").doc(tourId).get();
  const tourData = tourSnap.exists ? ((tourSnap.data() ?? {}) as Record<string, unknown>) : null;
  if (!tourData || !isTourAssignedToGuide(tourData, caller.guiaId)) {
    logger.warn("Tour scope denied: tour not assigned to caller", { uid: caller.uid, tourId });
    throw permissionDenied();
  }
}

export async function assertActiveUserWithPermission(
  request: CallableRequest,
  resource: PermissionResource,
  action: PermissionAction,
  options?: PermissionOptions,
): Promise<AuthorizedCaller> {
  const uid = assertAuthenticated(request);
  const loaded = await assertPermission(uid, resource, action);
  const caller: AuthorizedCaller = { uid, ...loaded };
  if (options?.tourId !== undefined) {
    await assertTourScope(caller, options.tourId);
  }
  return caller;
}

export const assertCallablePermission = assertActiveUserWithPermission;
