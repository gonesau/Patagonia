import {
  can as canOnRole,
  canViewFinancial as roleCanViewFinancial,
  getDefaultRoleById,
  isResourceReadOnly,
  type PermissionAction,
  type PermissionResource,
  type Role,
  type SystemRoleId,
} from "@/domain/roles";

export type { PermissionAction, PermissionResource, Role, SystemRoleId };

/** @deprecated Prefer Role-based checks via usePermissions / can(roleDefinition, ...) */
export type LegacyPermissionAction = PermissionAction | "manage" | "viewFinancial";

const RESOURCE_ROUTE: Record<PermissionResource, string> = {
  dashboard: "/dashboard",
  vagos: "/vagos",
  guias: "/guias",
  transporte: "/transporte",
  tours: "/tours",
  calendario: "/calendario",
  plantillas: "/plantillas",
  compras: "/compras",
  reportes: "/reportes",
  administracion: "/administracion",
  configuracion: "/configuracion",
  backup: "/configuracion",
  usuarios: "/administracion",
  roles: "/roles",
};

const DEFAULT_ROUTE_BY_ROLE: Record<SystemRoleId, string> = {
  admin: "/dashboard",
  guia: "/calendario",
  operador: "/tours",
};

function resolveRole(roleOrId: Role | string | null | undefined): Role | null {
  if (!roleOrId) {
    return null;
  }
  if (typeof roleOrId === "string") {
    return getDefaultRoleById(roleOrId);
  }
  return roleOrId;
}

function mapLegacyAction(action: LegacyPermissionAction): PermissionAction | "viewFinancial" {
  if (action === "manage") {
    return "update";
  }
  return action;
}

/**
 * Checks a permission against a Role document or a known system role id.
 * Legacy "manage" maps to update; callers that need create/delete should use those actions.
 */
export function can(
  roleOrId: Role | string | null | undefined,
  action: LegacyPermissionAction,
  resource: PermissionResource,
): boolean {
  const role = resolveRole(roleOrId);
  if (!role) {
    return false;
  }
  if (action === "viewFinancial") {
    return roleCanViewFinancial(role);
  }
  const mapped = mapLegacyAction(action);
  if (action === "manage") {
    return (
      canOnRole(role, "create", resource) ||
      canOnRole(role, "update", resource) ||
      canOnRole(role, "delete", resource)
    );
  }
  return canOnRole(role, mapped as PermissionAction, resource);
}

export function getDefaultRoute(roleOrId: Role | string | null): string {
  if (!roleOrId) {
    return "/login";
  }
  if (typeof roleOrId === "string") {
    if (roleOrId in DEFAULT_ROUTE_BY_ROLE) {
      return DEFAULT_ROUTE_BY_ROLE[roleOrId as SystemRoleId];
    }
    const role = getDefaultRoleById(roleOrId);
    if (role && canOnRole(role, "view", "dashboard")) {
      return "/dashboard";
    }
    if (role && canOnRole(role, "view", "calendario")) {
      return "/calendario";
    }
    if (role && canOnRole(role, "view", "tours")) {
      return "/tours";
    }
    return "/tours";
  }
  if (canOnRole(roleOrId, "view", "dashboard")) {
    return "/dashboard";
  }
  if (canOnRole(roleOrId, "view", "calendario")) {
    return "/calendario";
  }
  return "/tours";
}

export function getViewableResources(roleOrId: Role | string | null): PermissionResource[] {
  const role = resolveRole(roleOrId);
  if (!role) {
    return [];
  }
  return (Object.keys(RESOURCE_ROUTE) as PermissionResource[]).filter((resource) =>
    canOnRole(role, "view", resource),
  );
}

export function getResourceRoute(resource: PermissionResource): string {
  return RESOURCE_ROUTE[resource];
}

export function isReadOnlyResource(
  roleOrId: Role | string | null | undefined,
  resource: PermissionResource,
): boolean {
  return isResourceReadOnly(resolveRole(roleOrId), resource);
}
