import type { PermissionResource, ResourcePermissions, Role, RolePermissionMap } from "./types";
import { PERMISSION_RESOURCES } from "./types";

const none: ResourcePermissions = {};
const viewOnly: ResourcePermissions = { view: true };
const viewManage: ResourcePermissions = { view: true, create: true, update: true, delete: true };
const full: ResourcePermissions = { view: true, create: true, update: true, delete: true };

function buildMap(
  overrides: Partial<Record<PermissionResource, ResourcePermissions>>,
): RolePermissionMap {
  const map = {} as RolePermissionMap;
  for (const resource of PERMISSION_RESOURCES) {
    map[resource] = overrides[resource] ?? none;
  }
  return map;
}

const adminPermisos = buildMap(
  Object.fromEntries(PERMISSION_RESOURCES.map((resource) => [resource, full])) as Record<
    PermissionResource,
    ResourcePermissions
  >,
);

const guiaPermisos = buildMap({
  dashboard: viewOnly,
  vagos: viewManage,
  transporte: viewManage,
  tours: viewOnly,
  calendario: viewOnly,
});

const operadorPermisos = buildMap({
  tours: viewOnly,
  calendario: viewOnly,
});

function systemRole(
  id: "admin" | "guia" | "operador",
  nombre: string,
  descripcion: string,
  permisos: RolePermissionMap,
  extras: Pick<Role, "restringeToursAsignados" | "verFinanzas">,
): Role {
  return {
    id,
    nombre,
    descripcion,
    esSistema: true,
    restringeToursAsignados: extras.restringeToursAsignados,
    verFinanzas: extras.verFinanzas,
    permisos,
    activo: true,
    creadoEn: new Date(0),
  };
}

export const DEFAULT_ROLES: readonly Role[] = [
  systemRole(
    "admin",
    "Administrador",
    "Acceso completo a la plataforma, usuarios y roles.",
    adminPermisos,
    { restringeToursAsignados: false, verFinanzas: true },
  ),
  systemRole(
    "guia",
    "Guía",
    "Opera tours asignados, vagos y transporte sin finanzas globales.",
    guiaPermisos,
    { restringeToursAsignados: true, verFinanzas: false },
  ),
  systemRole(
    "operador",
    "Operador",
    "Consulta tours y calendario en modo lectura.",
    operadorPermisos,
    { restringeToursAsignados: false, verFinanzas: false },
  ),
];

export function getDefaultRoleById(roleId: string): Role | null {
  return DEFAULT_ROLES.find((role) => role.id === roleId) ?? null;
}
