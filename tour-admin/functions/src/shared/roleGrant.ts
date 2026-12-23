import { HttpsError } from "firebase-functions/v2/https";
import {
  PERMISSION_ACTIONS,
  PERMISSION_RESOURCES,
  roleHasPermission,
  type RolePermissionMap,
  type RoleRecord,
} from "./defaultRoles";

const ADMIN_ROLE_ID = "admin";
const GRANT_DENIED_MESSAGE = "No puedes otorgar permisos que no posees.";
const ADMIN_ONLY_MESSAGE = "Solo un administrador puede gestionar el rol admin.";

export interface RoleHolder {
  roleId: string;
  role: RoleRecord;
}

export function isAdminRoleId(roleId: string): boolean {
  return roleId === ADMIN_ROLE_ID;
}

export function assertPermissionsWithinCallerGrant(callerRole: RoleRecord, requested: RolePermissionMap): void {
  for (const resource of PERMISSION_RESOURCES) {
    for (const action of PERMISSION_ACTIONS) {
      if (requested[resource]?.[action] === true && !roleHasPermission(callerRole, resource, action)) {
        throw new HttpsError("permission-denied", GRANT_DENIED_MESSAGE);
      }
    }
  }
}

export function assertFinanceWithinCallerGrant(callerRole: RoleRecord, requestedVerFinanzas: boolean): void {
  if (requestedVerFinanzas && !callerRole.verFinanzas) {
    throw new HttpsError("permission-denied", GRANT_DENIED_MESSAGE);
  }
}

export function assertCallerIsAdmin(caller: RoleHolder): void {
  if (!isAdminRoleId(caller.roleId)) {
    throw new HttpsError("permission-denied", ADMIN_ONLY_MESSAGE);
  }
}

export function assertRoleWithinCallerGrant(caller: RoleHolder, target: RoleRecord): void {
  if (isAdminRoleId(target.id)) {
    assertCallerIsAdmin(caller);
  }
  if (caller.role.restringeToursAsignados && !target.restringeToursAsignados) {
    throw new HttpsError("permission-denied", GRANT_DENIED_MESSAGE);
  }
  assertPermissionsWithinCallerGrant(caller.role, target.permisos);
  assertFinanceWithinCallerGrant(caller.role, target.verFinanzas);
}
