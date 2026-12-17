import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallableRequest } from "firebase-functions/v2/https";

const authMock = vi.hoisted(() => ({
  getUserByEmail: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  revokeRefreshTokens: vi.fn(),
  deleteUser: vi.fn(),
}));

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => authMock }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));
vi.mock("../shared/emailService", () => ({ sendEmail: vi.fn(async () => undefined) }));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { createSystemUserHandler, isAuthUserNotFound, sanitizeHtmlText } from "./createSystemUser";

const FULL_ACCESS = {
  usuarios: { view: true, create: true, update: true },
  roles: { view: true, update: true },
};

function buildRequest(uid: string, data: Record<string, unknown>): CallableRequest {
  return { auth: { uid, token: {} }, data } as unknown as CallableRequest;
}

function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { email: "New.User@Example.com", nombre: "Nueva Persona", rol: "operador", ...overrides };
}

function seedDatabase(extra: Record<string, Record<string, unknown>> = {}): void {
  fakeAdminDb.reset({
    "usuarios_sistema/admin": { activo: true, rol: "admin" },
    "usuarios_sistema/hr": { activo: true, rol: "hr" },
    "usuarios_sistema/rolesOnly": { activo: true, rol: "rolesOnly" },
    "usuarios_sistema/noCreate": { activo: true, rol: "noCreate" },
    "roles/admin": { activo: true, permisos: FULL_ACCESS },
    "roles/noCreate": { activo: true, permisos: { usuarios: { view: true }, roles: { view: true, update: true } } },
    "roles/hr": { activo: true, permisos: { usuarios: { view: true, create: true, update: true } } },
    "roles/rolesOnly": { activo: true, permisos: { usuarios: { view: true, create: true }, roles: { view: true, update: true } } },
    "roles/operador": { activo: true, permisos: {} },
    "roles/inactivo": { activo: false, permisos: {} },
    "roles/guia": { activo: true, restringeToursAsignados: true, permisos: {} },
    "guias/g1": { nombre: "Guia Uno" },
    ...extra,
  });
}

describe("createSystemUser helpers", () => {
  it("detects auth/user-not-found only", () => {
    expect(isAuthUserNotFound({ code: "auth/user-not-found" })).toBe(true);
    expect(isAuthUserNotFound({ code: "auth/insufficient-permission" })).toBe(false);
    expect(isAuthUserNotFound(null)).toBe(false);
  });

  it("escapes html in invitation payloads", () => {
    expect(sanitizeHtmlText(`<img src=x onerror="alert(1)">`)).toBe(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
    );
  });
});

describe("createSystemUserHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedDatabase();
    authMock.getUserByEmail.mockRejectedValue({ code: "auth/user-not-found" });
    authMock.createUser.mockImplementation(async (input: { email: string }) => ({ uid: "new-uid", email: input.email }));
    authMock.updateUser.mockImplementation(async (uid: string) => ({ uid }));
  });

  it("rejects callers without usuarios.create", async () => {
    await expect(createSystemUserHandler(buildRequest("noCreate", validPayload()))).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(authMock.createUser).not.toHaveBeenCalled();
  });
  it("requires roles.update to assign any role", async () => {
    await expect(createSystemUserHandler(buildRequest("hr", validPayload()))).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(authMock.createUser).not.toHaveBeenCalled();
  });

  it("rejects roles without a Firestore document even when a default role has that id", async () => {
    fakeAdminDb.reset({
      "usuarios_sistema/admin": { activo: true, rol: "admin" },
      "roles/admin": { activo: true, permisos: FULL_ACCESS },
    });
    await expect(createSystemUserHandler(buildRequest("admin", validPayload({ rol: "operador" })))).rejects.toMatchObject({
      code: "invalid-argument",
    });
    expect(authMock.createUser).not.toHaveBeenCalled();
  });
  it("rejects inactive roles", async () => {
    await expect(createSystemUserHandler(buildRequest("admin", validPayload({ rol: "inactivo" })))).rejects.toMatchObject({
      code: "invalid-argument",
    });
  });

  it("requires a guide reference for roles restricted to assigned tours", async () => {
    await expect(createSystemUserHandler(buildRequest("admin", validPayload({ rol: "guia" })))).rejects.toMatchObject({
      code: "invalid-argument",
    });
    await expect(
      createSystemUserHandler(buildRequest("admin", validPayload({ rol: "guia", guiaId: "missing" }))),
    ).rejects.toMatchObject({ code: "invalid-argument" });
  });

  it("creates a new auth user and profile with a random temporary password", async () => {
    const result = await createSystemUserHandler(buildRequest("admin", validPayload({ rol: "guia", guiaId: "g1" })));
    expect(result).toEqual({ uid: "new-uid", invitationSent: false });
    const created = authMock.createUser.mock.calls[0][0] as { email: string; password: string };
    expect(created.email).toBe("new.user@example.com");
    expect(created.password.length).toBeGreaterThanOrEqual(24);
    expect(fakeAdminDb.read("usuarios_sistema/new-uid")).toMatchObject({
      rol: "guia",
      guiaId: "g1",
      activo: true,
    });
  });

  it("generates a different password for each user", async () => {
    await createSystemUserHandler(buildRequest("admin", validPayload()));
    await createSystemUserHandler(buildRequest("admin", validPayload({ email: "other@example.com" })));
    const [first, second] = authMock.createUser.mock.calls.map((call) => (call[0] as { password: string }).password);
    expect(first).not.toBe(second);
  });

  it("rejects an existing auth account that has no system profile and leaves it untouched", async () => {
    authMock.getUserByEmail.mockResolvedValue({ uid: "foreign-uid" });
    await expect(createSystemUserHandler(buildRequest("admin", validPayload()))).rejects.toMatchObject({
      code: "failed-precondition",
      message: "No fue posible crear el usuario.",
    });
    expect(authMock.updateUser).not.toHaveBeenCalled();
    expect(authMock.createUser).not.toHaveBeenCalled();
    expect(fakeAdminDb.read("usuarios_sistema/foreign-uid")).toBeUndefined();
  });

  it("rejects when an active system user already exists", async () => {
    authMock.getUserByEmail.mockResolvedValue({ uid: "existing" });
    seedDatabase({ "usuarios_sistema/existing": { activo: true, rol: "operador" } });
    await expect(createSystemUserHandler(buildRequest("admin", validPayload()))).rejects.toMatchObject({
      code: "already-exists",
    });
  });

  it("reactivates a deactivated user with a fresh password and revoked tokens", async () => {
    authMock.getUserByEmail.mockResolvedValue({ uid: "old-uid" });
    seedDatabase({ "usuarios_sistema/old-uid": { activo: false, rol: "admin", creadoEn: "keep" } });
    const result = await createSystemUserHandler(buildRequest("admin", validPayload()));
    expect(result.uid).toBe("old-uid");
    const update = authMock.updateUser.mock.calls[0] as [string, { disabled: boolean; password: string }];
    expect(update[0]).toBe("old-uid");
    expect(update[1].disabled).toBe(false);
    expect(update[1].password.length).toBeGreaterThanOrEqual(24);
    expect(authMock.revokeRefreshTokens).toHaveBeenCalledWith("old-uid");
    expect(fakeAdminDb.read("usuarios_sistema/old-uid")).toMatchObject({ activo: true, rol: "operador", creadoEn: "keep" });
  });

  it("does not reactivate without usuarios.update", async () => {
    authMock.getUserByEmail.mockResolvedValue({ uid: "old-uid" });
    seedDatabase({ "usuarios_sistema/old-uid": { activo: false, rol: "operador" } });
    await expect(createSystemUserHandler(buildRequest("rolesOnly", validPayload()))).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(authMock.updateUser).not.toHaveBeenCalled();
    expect(fakeAdminDb.read("usuarios_sistema/old-uid")).toMatchObject({ activo: false });
  });

  it("never reactivates permanently deleted users", async () => {
    authMock.getUserByEmail.mockResolvedValue({ uid: "old-uid" });
    seedDatabase({ "usuarios_sistema/old-uid": { activo: false, rol: "operador", eliminadoDefinitivamente: true } });
    await expect(createSystemUserHandler(buildRequest("admin", validPayload()))).rejects.toMatchObject({
      code: "failed-precondition",
    });
    expect(authMock.updateUser).not.toHaveBeenCalled();
  });

  it("returns a generic error for unexpected auth failures", async () => {
    authMock.createUser.mockRejectedValue({ code: "auth/internal-error", message: "secret backend detail" });
    await expect(createSystemUserHandler(buildRequest("admin", validPayload()))).rejects.toMatchObject({
      code: "internal",
      message: "No fue posible crear el usuario.",
    });
  });

  describe("target role ceiling", () => {
    const rolesCreator = {
      "usuarios_sistema/creator": { activo: true, rol: "creator" },
      "roles/creator": {
        activo: true,
        permisos: { usuarios: { view: true, create: true, update: true }, roles: { view: true, update: true }, tours: { view: true } },
      },
      "roles/toursEditor": { activo: true, permisos: { tours: { view: true, update: true } } },
      "roles/finance": { activo: true, verFinanzas: true, permisos: { tours: { view: true } } },
      "roles/toursViewer": { activo: true, permisos: { tours: { view: true } } },
    };

    beforeEach(() => seedDatabase(rolesCreator));

    it("rejects assigning a role with permissions the caller does not hold", async () => {
      await expect(createSystemUserHandler(buildRequest("creator", validPayload({ rol: "toursEditor" })))).rejects.toMatchObject({
        code: "permission-denied",
      });
      expect(authMock.createUser).not.toHaveBeenCalled();
    });

    it("rejects assigning a role with verFinanzas when the caller lacks it", async () => {
      await expect(createSystemUserHandler(buildRequest("creator", validPayload({ rol: "finance" })))).rejects.toMatchObject({
        code: "permission-denied",
      });
      expect(authMock.createUser).not.toHaveBeenCalled();
    });

    it("rejects assigning the admin role as a non-admin even with equal permissions", async () => {
      seedDatabase({
        ...rolesCreator,
        "roles/admin": { activo: true, esSistema: true, permisos: FULL_ACCESS },
        "roles/creator": { activo: true, permisos: FULL_ACCESS },
      });
      await expect(createSystemUserHandler(buildRequest("creator", validPayload({ rol: "admin" })))).rejects.toMatchObject({
        code: "permission-denied",
      });
      expect(authMock.createUser).not.toHaveBeenCalled();
    });

    it("allows assigning a role within the caller grant", async () => {
      await expect(createSystemUserHandler(buildRequest("creator", validPayload({ rol: "toursViewer" })))).resolves.toMatchObject({
        uid: "new-uid",
      });
    });

    it("allows an admin to assign the admin role", async () => {
      await expect(createSystemUserHandler(buildRequest("admin", validPayload({ rol: "admin" })))).resolves.toMatchObject({
        uid: "new-uid",
      });
    });

    it("applies the role ceiling on the reactivation path", async () => {
      authMock.getUserByEmail.mockResolvedValue({ uid: "old-uid" });
      seedDatabase({ ...rolesCreator, "usuarios_sistema/old-uid": { activo: false, rol: "operador" } });
      await expect(createSystemUserHandler(buildRequest("creator", validPayload({ rol: "toursEditor" })))).rejects.toMatchObject({
        code: "permission-denied",
      });
      expect(authMock.updateUser).not.toHaveBeenCalled();
      expect(fakeAdminDb.read("usuarios_sistema/old-uid")).toMatchObject({ activo: false, rol: "operador" });
    });

    it("does not let a non-admin reactivate and overwrite a deactivated admin profile", async () => {
      authMock.getUserByEmail.mockResolvedValue({ uid: "old-admin" });
      seedDatabase({ ...rolesCreator, "usuarios_sistema/old-admin": { activo: false, rol: "admin" } });
      await expect(createSystemUserHandler(buildRequest("creator", validPayload({ rol: "toursViewer" })))).rejects.toMatchObject({
        code: "permission-denied",
      });
      expect(authMock.updateUser).not.toHaveBeenCalled();
      expect(fakeAdminDb.read("usuarios_sistema/old-admin")).toMatchObject({ activo: false, rol: "admin" });
    });
  });

  it("rolls back a newly created auth user when the profile cannot be written", async () => {
    const failingProfile = vi.spyOn(fakeAdminDb, "write").mockImplementation(() => {
      throw new Error("firestore down");
    });
    await expect(createSystemUserHandler(buildRequest("admin", validPayload()))).rejects.toMatchObject({
      code: "internal",
    });
    failingProfile.mockRestore();
    expect(authMock.deleteUser).toHaveBeenCalledWith("new-uid");
  });
});
