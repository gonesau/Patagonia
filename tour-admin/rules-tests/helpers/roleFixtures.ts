import { DEFAULT_ROLE_RECORDS } from "../../functions/src/shared/defaultRoles";
import type {
  PermissionResource,
  ResourcePermissions,
  RolePermissionMap,
  RoleRecord,
} from "../../functions/src/shared/defaultRoles";

const ALL_RESOURCES = Object.keys(DEFAULT_ROLE_RECORDS[0].permisos) as PermissionResource[];

const VIEW: ResourcePermissions = { view: true };
const VIEW_UPDATE: ResourcePermissions = { view: true, update: true };
const VIEW_CREATE: ResourcePermissions = { view: true, create: true };

interface CustomRoleOptions {
  id: string;
  verFinanzas?: boolean;
  restringeToursAsignados?: boolean;
  activo?: boolean;
  permisos: Partial<Record<PermissionResource, ResourcePermissions>>;
}

function buildPermissionMap(
  overrides: Partial<Record<PermissionResource, ResourcePermissions>>,
): RolePermissionMap {
  const map = {} as RolePermissionMap;
  for (const resource of ALL_RESOURCES) {
    map[resource] = overrides[resource] ?? {};
  }
  return map;
}

function buildCustomRole(options: CustomRoleOptions): RoleRecord {
  return {
    id: options.id,
    nombre: options.id,
    descripcion: `Test fixture role ${options.id}`,
    esSistema: false,
    restringeToursAsignados: options.restringeToursAsignados ?? false,
    verFinanzas: options.verFinanzas ?? false,
    activo: options.activo ?? true,
    permisos: buildPermissionMap(options.permisos),
  };
}

function getDefaultRole(roleId: string): RoleRecord {
  const role = DEFAULT_ROLE_RECORDS.find((candidate) => candidate.id === roleId);
  if (!role) {
    throw new Error(`Default role not found: ${roleId}`);
  }
  return role;
}

const ACCOUNTANT_ROLE = buildCustomRole({
  id: "contador",
  verFinanzas: true,
  permisos: { tours: VIEW_UPDATE },
});

const TOUR_EDITOR_ROLE = buildCustomRole({
  id: "editorTours",
  verFinanzas: false,
  permisos: { tours: VIEW_UPDATE },
});

const USER_MANAGER_ROLE = buildCustomRole({
  id: "gestorUsuarios",
  permisos: { usuarios: VIEW_UPDATE },
});

const USER_AND_ROLE_MANAGER_ROLE = buildCustomRole({
  id: "gestorUsuariosRoles",
  permisos: { usuarios: VIEW_UPDATE, roles: VIEW_UPDATE },
});

const UPDATE_ONLY_ROLE = buildCustomRole({
  id: "soloActualizar",
  permisos: {
    guias: VIEW_UPDATE,
    administracion: VIEW_UPDATE,
    configuracion: VIEW_UPDATE,
  },
});

const BACKUP_OPERATOR_ROLE = buildCustomRole({
  id: "respaldos",
  permisos: { backup: VIEW_CREATE },
});

const BACKUP_VIEWER_ROLE = buildCustomRole({
  id: "lectorRespaldos",
  permisos: { backup: VIEW },
});

const LEGACY_WRITING_GUIDE_ROLE = buildCustomRole({
  id: "guiaConEscritura",
  restringeToursAsignados: true,
  permisos: {
    tours: VIEW,
    vagos: { view: true, create: true, update: true, delete: true },
    transporte: { view: true, create: true, update: true, delete: true },
  },
});

const GUIDE_WITH_TRANSPORT_ROLE = buildCustomRole({
  id: "guiaConTransporte",
  restringeToursAsignados: true,
  permisos: { tours: VIEW, transporte: VIEW },
});

const TRANSPORT_VIEWER_ROLE = buildCustomRole({
  id: "lectorTransporte",
  permisos: { transporte: VIEW },
});

const GUIDE_WITH_TOURS_ROLE = buildCustomRole({
  id: "guiaConTours",
  restringeToursAsignados: true,
  permisos: { tours: { view: true, create: true, update: true, delete: true } },
});

const GUIDE_WITH_FINANCE_ROLE = buildCustomRole({
  id: "guiaConFinanzas",
  restringeToursAsignados: true,
  verFinanzas: true,
  permisos: { tours: VIEW },
});

const ADMINISTRATION_VIEWER_ROLE = buildCustomRole({
  id: "lectorAdministracion",
  permisos: { tours: VIEW, administracion: VIEW },
});

const DISABLED_ROLE = buildCustomRole({
  id: "desactivado",
  activo: false,
  verFinanzas: true,
  permisos: Object.fromEntries(
    ALL_RESOURCES.map((resource) => [resource, { view: true, create: true, update: true, delete: true }]),
  ) as Record<PermissionResource, ResourcePermissions>,
});

export const SEEDED_ROLES: RoleRecord[] = [
  getDefaultRole("admin"),
  getDefaultRole("operador"),
  getDefaultRole("guia"),
  ACCOUNTANT_ROLE,
  TOUR_EDITOR_ROLE,
  USER_MANAGER_ROLE,
  USER_AND_ROLE_MANAGER_ROLE,
  UPDATE_ONLY_ROLE,
  BACKUP_OPERATOR_ROLE,
  BACKUP_VIEWER_ROLE,
  LEGACY_WRITING_GUIDE_ROLE,
  GUIDE_WITH_TRANSPORT_ROLE,
  TRANSPORT_VIEWER_ROLE,
  GUIDE_WITH_TOURS_ROLE,
  GUIDE_WITH_FINANCE_ROLE,
  ADMINISTRATION_VIEWER_ROLE,
  DISABLED_ROLE,
];
