import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallableRequest } from "firebase-functions/v2/https";

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { assertPermissionsWithinCallerGrant, saveRoleHandler, seedDefaultRolesHandler } from "./rolesCallables";
import { DEFAULT_ROLE_RECORDS } from "../shared/defaultRoles";

const ALL_ACTIONS = { view: true, create: true, update: true, delete: true };

function buildRequest(uid: string, data: Record<string, unknown>): CallableRequest {
  return { auth: { uid, token: {} }, data } as unknown as CallableRequest;
}

function adminPermissions(): Record<string, unknown> {
  const defaultAdmin = DEFAULT_ROLE_RECORDS.find((role) => role.id === "admin");
  return { ...defaultAdmin?.permisos };
}

function rolePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nombre: "Supervisor",
    permisos: { tours: { view: true, update: true } },
    ...overrides,
  };
}

function seedDatabase(): void {
  fakeAdminDb.reset({
    "usuarios_sistema/admin": { activo: true, rol: "admin" },
    "usuarios_sistema/editor": { activo: true, rol: "roleseditor" },
    "usuarios_sistema/outsider": { activo: true, rol: "outsider" },
    "roles/admin": { activo: true, esSistema: true, permisos: adminPermissions() },
    "roles/roleseditor": {
      activo: true,
      permisos: { roles: { view: true, update: true }, tours: { view: true, update: true } },
    },
    "roles/outsider": { activo: true, permisos: { tours: { view: true } } },
    "roles/supervisor": { activo: true, nombre: "Supervisor", permisos: {} },
  });
}

describe("saveRoleHandler", () => {
  beforeEach(seedDatabase);

  it("requires roles.update", async () => {
    await expect(saveRoleHandler(buildRequest("outsider", rolePayload()))).rejects.toMatchObject({
      code: "permission-denied",
    });
  });

  it("forbids editing the role currently assigned to the caller", async () => {
    await expect(
      saveRoleHandler(buildRequest("editor", rolePayload({ id: "roleseditor", nombre: "Editor de roles" }))),
    ).rejects.toMatchObject({ code: "failed-precondition" });
    expect(fakeAdminDb.read("roles/roleseditor")).toMatchObject({ activo: true, permisos: { roles: { view: true, update: true }, tours: { view: true, update: true } } });
  });

  it("forbids an admin from editing the admin role", async () => {
    await expect(
      saveRoleHandler(buildRequest("admin", rolePayload({ id: "admin", nombre: "Administrador", permisos: adminPermissions() }))),
    ).rejects.toMatchObject({ code: "failed-precondition" });
  });

  it("allows editing a different role", async () => {
    await expect(saveRoleHandler(buildRequest("editor", rolePayload({ id: "supervisor" })))).resolves.toEqual({
      id: "supervisor",
    });
    expect(fakeAdminDb.read("roles/supervisor")).toMatchObject({
      permisos: { tours: { view: true, update: true } },
    });
  });

  it("rejects granting permissions the caller does not hold", async () => {
    await expect(
      saveRoleHandler(
        buildRequest("editor", rolePayload({ id: "supervisor", permisos: { usuarios: { view: true, create: true } } })),
      ),
    ).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("requires roles.create to create a new role", async () => {
    await expect(saveRoleHandler(buildRequest("editor", rolePayload({ nombre: "Nuevo Rol" })))).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(fakeAdminDb.read("roles/nuevo-rol")).toBeUndefined();
  });

  it("does not let a non-admin deactivate the admin role", async () => {
    fakeAdminDb.reset({
      "usuarios_sistema/editor": { activo: true, rol: "roleseditor" },
      "roles/roleseditor": { activo: true, permisos: { roles: { view: true, update: true } } },
      "roles/admin": { activo: true, esSistema: true, permisos: adminPermissions() },
    });
    await expect(
      saveRoleHandler(
        buildRequest("editor", rolePayload({ id: "admin", nombre: "Administrador", permisos: adminPermissions(), activo: false })),
      ),
    ).rejects.toMatchObject({ code: "failed-precondition" });
    expect(fakeAdminDb.read("roles/admin")).toMatchObject({ activo: true });
  });
});

describe("assertPermissionsWithinCallerGrant", () => {
  it("accepts a subset of the caller permissions", () => {
    const role = DEFAULT_ROLE_RECORDS[0];
    const requested = adminPermissions() as never;
    expect(() => assertPermissionsWithinCallerGrant(role, requested)).not.toThrow();
  });

  it("rejects permissions beyond the caller role", () => {
    const guide = DEFAULT_ROLE_RECORDS.find((role) => role.id === "guia");
    const requested = { ...adminPermissions(), tours: ALL_ACTIONS } as never;
    expect(() => assertPermissionsWithinCallerGrant(guide!, requested)).toThrowError(/permisos/);
  });
});

describe("seedDefaultRolesHandler", () => {
  beforeEach(seedDatabase);

  it("requires roles.update", async () => {
    await expect(seedDefaultRolesHandler(buildRequest("outsider", {}))).rejects.toMatchObject({
      code: "permission-denied",
    });
  });

  it("creates only the missing default roles and keeps existing ones untouched", async () => {
    const adminBefore = fakeAdminDb.read("roles/admin");
    const result = await seedDefaultRolesHandler(buildRequest("admin", {}));
    expect(result).toEqual({ created: 2, updated: 0 });
    expect(fakeAdminDb.read("roles/admin")).toBe(adminBefore);
    expect(fakeAdminDb.read("roles/guia")).toMatchObject({ esSistema: true });
    expect(fakeAdminDb.read("roles/operador")).toMatchObject({ esSistema: true });
  });

  it("does nothing when all default roles already exist", async () => {
    await seedDefaultRolesHandler(buildRequest("admin", {}));
    await expect(seedDefaultRolesHandler(buildRequest("admin", {}))).resolves.toEqual({ created: 0, updated: 0 });
  });
});
