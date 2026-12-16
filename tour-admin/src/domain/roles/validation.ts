import {
  PERMISSION_ACTIONS,
  PERMISSION_RESOURCES,
  type PermissionAction,
  type PermissionResource,
  type Role,
  type RoleInput,
  type RolePermissionMap,
} from "./types";

export class RoleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RoleValidationError";
  }
}

const ROLE_ID_PATTERN = /^[a-z][a-z0-9_-]{1,62}$/;

export function slugifyRoleId(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

export function assertValidRoleId(roleId: string): void {
  if (!ROLE_ID_PATTERN.test(roleId)) {
    throw new RoleValidationError(
      "El id del rol debe empezar con letra minúscula y usar solo a-z, 0-9, _ o -.",
    );
  }
}

function ensureMutationRequiresView(permisos: RolePermissionMap): void {
  for (const resource of PERMISSION_RESOURCES) {
    const entry = permisos[resource] ?? {};
    const mutations: PermissionAction[] = ["create", "update", "delete"];
    const hasMutation = mutations.some((action) => entry[action] === true);
    if (hasMutation && entry.view !== true) {
      throw new RoleValidationError(
        `El recurso "${resource}" requiere permiso "view" si tiene create, update o delete.`,
      );
    }
  }
}

function ensureAdminRolesAccess(role: RoleInput, existing?: Role | null): void {
  const isSystemAdmin = existing?.esSistema === true && existing.id === "admin";
  const willBeSystemAdmin = role.esSistema === true && (role.id ?? existing?.id) === "admin";
  if (!isSystemAdmin && !willBeSystemAdmin) {
    return;
  }

  const rolesPerms = role.permisos.roles ?? {};
  for (const action of PERMISSION_ACTIONS) {
    if (rolesPerms[action] !== true) {
      throw new RoleValidationError(
        'El rol de sistema "admin" no puede perder acceso completo al recurso "roles".',
      );
    }
  }
  if (role.permisos.usuarios?.view !== true) {
    throw new RoleValidationError(
      'El rol de sistema "admin" debe conservar al menos "view" sobre "usuarios".',
    );
  }
}

export function normalizePermissionMap(
  input: Partial<Record<PermissionResource, Partial<Record<PermissionAction, boolean>>>>,
): RolePermissionMap {
  const result = {} as RolePermissionMap;
  for (const resource of PERMISSION_RESOURCES) {
    const source = input[resource] ?? {};
    result[resource] = {
      view: source.view === true,
      create: source.create === true,
      update: source.update === true,
      delete: source.delete === true,
    };
  }
  return result;
}

export function validateRoleInput(input: RoleInput, existing?: Role | null): RoleInput {
  const nombre = input.nombre.trim();
  if (nombre.length < 2) {
    throw new RoleValidationError("El nombre del rol es obligatorio.");
  }

  const roleId = (input.id ?? existing?.id ?? slugifyRoleId(nombre)).trim();
  assertValidRoleId(roleId);

  if (existing?.esSistema && existing.id !== roleId) {
    throw new RoleValidationError("No se puede cambiar el id de un rol de sistema.");
  }

  const permisos = normalizePermissionMap(input.permisos);
  ensureMutationRequiresView(permisos);

  const normalized: RoleInput = {
    id: roleId,
    nombre,
    descripcion: input.descripcion.trim(),
    esSistema: existing?.esSistema ?? Boolean(input.esSistema),
    restringeToursAsignados: Boolean(input.restringeToursAsignados),
    verFinanzas: Boolean(input.verFinanzas),
    permisos,
    activo: input.activo !== false,
  };

  ensureAdminRolesAccess(normalized, existing);
  return normalized;
}

export function assertRoleCanBeDeleted(role: Role, assignedUserCount: number): void {
  if (role.esSistema) {
    throw new RoleValidationError("No se pueden eliminar roles de sistema.");
  }
  if (assignedUserCount > 0) {
    throw new RoleValidationError(
      `El rol tiene ${assignedUserCount} usuario(s) asignado(s). Reasignalos antes de eliminar.`,
    );
  }
}
