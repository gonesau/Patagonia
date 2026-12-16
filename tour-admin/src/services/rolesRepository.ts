import { collection, doc, getDoc, getDocs, orderBy, query } from "firebase/firestore";
import type { Role, RolePermissionMap } from "@/domain/roles";
import { DEFAULT_ROLES, getDefaultRoleById, normalizePermissionMap } from "@/domain/roles";
import { db } from "./firebase";
import { timestampToDate } from "./firestoreMappers";

const rolesCollection = collection(db, "roles");

function emptyPermisos(): RolePermissionMap {
  return normalizePermissionMap({});
}

function mapRole(id: string, data: Record<string, unknown>): Role {
  const normalized = timestampToDate(data);
  const rawPermisos =
    typeof normalized.permisos === "object" && normalized.permisos !== null
      ? (normalized.permisos as RolePermissionMap)
      : emptyPermisos();

  return {
    id,
    nombre: String(normalized.nombre ?? id),
    descripcion: String(normalized.descripcion ?? ""),
    esSistema: Boolean(normalized.esSistema),
    restringeToursAsignados: Boolean(normalized.restringeToursAsignados),
    verFinanzas: Boolean(normalized.verFinanzas),
    permisos: normalizePermissionMap(rawPermisos),
    activo: normalized.activo !== false,
    creadoEn: normalized.creadoEn instanceof Date ? normalized.creadoEn : new Date(),
    actualizadoEn:
      normalized.actualizadoEn instanceof Date ? normalized.actualizadoEn : undefined,
  };
}

function defaultSystemRoles(): Role[] {
  return [...DEFAULT_ROLES];
}

function logRolesReadFailure(context: string, error: unknown): void {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: string }).code ?? "unknown")
      : "unknown";
  console.warn(`[rolesRepository] ${context}; using default roles`, { code, error });
}

export interface RolesRepository {
  listAll(): Promise<Role[]>;
  getById(roleId: string): Promise<Role | null>;
  getByIdWithFallback(roleId: string): Promise<Role | null>;
}

export const rolesRepository: RolesRepository = {
  async listAll(): Promise<Role[]> {
    try {
      const snapshot = await getDocs(query(rolesCollection, orderBy("nombre", "asc")));
      if (snapshot.empty) {
        return defaultSystemRoles();
      }
      return snapshot.docs.map((item) => mapRole(item.id, item.data()));
    } catch (error) {
      logRolesReadFailure("listAll failed", error);
      return defaultSystemRoles();
    }
  },

  async getById(roleId: string): Promise<Role | null> {
    const snapshot = await getDoc(doc(db, "roles", roleId));
    if (!snapshot.exists()) {
      return null;
    }
    return mapRole(snapshot.id, snapshot.data());
  },

  async getByIdWithFallback(roleId: string): Promise<Role | null> {
    try {
      const fromDb = await this.getById(roleId);
      if (fromDb) {
        return fromDb;
      }
    } catch (error) {
      logRolesReadFailure(`getByIdWithFallback(${roleId}) failed`, error);
    }
    return getDefaultRoleById(roleId);
  },
};
