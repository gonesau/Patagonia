export type PermissionAction = "view" | "create" | "update" | "delete";

export type PermissionResource =
  | "dashboard"
  | "vagos"
  | "guias"
  | "transporte"
  | "tours"
  | "calendario"
  | "plantillas"
  | "compras"
  | "reportes"
  | "administracion"
  | "configuracion"
  | "backup"
  | "usuarios"
  | "roles";

export type ResourcePermissions = Partial<Record<PermissionAction, boolean>>;
export type RolePermissionMap = Record<PermissionResource, ResourcePermissions>;

export interface RoleRecord {
  id: string;
  nombre: string;
  descripcion: string;
  esSistema: boolean;
  restringeToursAsignados: boolean;
  verFinanzas: boolean;
  permisos: RolePermissionMap;
  activo: boolean;
}

export const PERMISSION_RESOURCES: PermissionResource[] = [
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

export const PERMISSION_ACTIONS: PermissionAction[] = ["view", "create", "update", "delete"];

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

export const DEFAULT_ROLE_RECORDS: RoleRecord[] = [
  {
    id: "admin",
    nombre: "Administrador",
    descripcion: "Acceso completo a la plataforma, usuarios y roles.",
    esSistema: true,
    restringeToursAsignados: false,
    verFinanzas: true,
    activo: true,
    permisos: buildMap(Object.fromEntries(PERMISSION_RESOURCES.map((r) => [r, full])) as Record<
      PermissionResource,
      ResourcePermissions
    >),
  },
  {
    id: "guia",
    nombre: "Guía",
    descripcion: "Opera tours asignados, vagos y transporte sin finanzas globales.",
    esSistema: true,
    restringeToursAsignados: true,
    verFinanzas: false,
    activo: true,
    permisos: buildMap({
      dashboard: viewOnly,
      vagos: viewManage,
      transporte: viewManage,
      tours: viewOnly,
      calendario: viewOnly,
    }),
  },
  {
    id: "operador",
    nombre: "Operador",
    descripcion: "Consulta tours y calendario en modo lectura.",
    esSistema: true,
    restringeToursAsignados: false,
    verFinanzas: false,
    activo: true,
    permisos: buildMap({
      tours: viewOnly,
      calendario: viewOnly,
    }),
  },
];

export function getDefaultRoleRecord(roleId: string): RoleRecord | null {
  return DEFAULT_ROLE_RECORDS.find((role) => role.id === roleId) ?? null;
}

export function roleHasPermission(
  role: RoleRecord,
  resource: PermissionResource,
  action: PermissionAction,
): boolean {
  if (!role.activo) {
    return false;
  }
  if (action !== "view" && role.permisos[resource]?.view !== true) {
    return false;
  }
  return role.permisos[resource]?.[action] === true;
}
