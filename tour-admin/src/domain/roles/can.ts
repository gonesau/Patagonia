import type {
  PermissionAction,
  PermissionResource,
  Role,
  RolePermissionMap,
} from "./types";

export function can(
  role: Role | null | undefined,
  action: PermissionAction,
  resource: PermissionResource,
): boolean {
  if (!role || !role.activo) {
    return false;
  }
  return role.permisos[resource]?.[action] === true;
}

export function canView(role: Role | null | undefined, resource: PermissionResource): boolean {
  return can(role, "view", resource);
}

export function canCreate(role: Role | null | undefined, resource: PermissionResource): boolean {
  return can(role, "view", resource) && can(role, "create", resource);
}

export function canUpdate(role: Role | null | undefined, resource: PermissionResource): boolean {
  return can(role, "view", resource) && can(role, "update", resource);
}

export function canDelete(role: Role | null | undefined, resource: PermissionResource): boolean {
  return can(role, "view", resource) && can(role, "delete", resource);
}

export function isResourceReadOnly(
  role: Role | null | undefined,
  resource: PermissionResource,
): boolean {
  return (
    canView(role, resource) &&
    !can(role, "create", resource) &&
    !can(role, "update", resource) &&
    !can(role, "delete", resource)
  );
}

export function canViewFinancial(role: Role | null | undefined): boolean {
  return Boolean(role?.activo && role.verFinanzas);
}

export function restrictsAssignedTours(role: Role | null | undefined): boolean {
  return Boolean(role?.activo && role.restringeToursAsignados);
}

export function hasAnyPermission(
  permissions: RolePermissionMap,
  action: PermissionAction,
  resource: PermissionResource,
): boolean {
  return permissions[resource]?.[action] === true;
}
