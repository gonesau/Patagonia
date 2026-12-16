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

export type SystemRoleId = "admin" | "guia" | "operador";

export interface Role {
  id: string;
  nombre: string;
  descripcion: string;
  esSistema: boolean;
  restringeToursAsignados: boolean;
  verFinanzas: boolean;
  permisos: RolePermissionMap;
  activo: boolean;
  creadoEn: Date;
  actualizadoEn?: Date;
}

export interface RoleInput {
  id?: string;
  nombre: string;
  descripcion: string;
  esSistema?: boolean;
  restringeToursAsignados: boolean;
  verFinanzas: boolean;
  permisos: RolePermissionMap;
  activo?: boolean;
}

export const PERMISSION_RESOURCES: readonly PermissionResource[] = [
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
] as const;

export const PERMISSION_ACTIONS: readonly PermissionAction[] = [
  "view",
  "create",
  "update",
  "delete",
] as const;

export const SYSTEM_ROLE_IDS: readonly SystemRoleId[] = ["admin", "guia", "operador"] as const;
