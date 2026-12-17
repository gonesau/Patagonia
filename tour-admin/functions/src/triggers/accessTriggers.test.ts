import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({
  updateUser: vi.fn(async () => undefined),
  revokeRefreshTokens: vi.fn(async () => undefined),
  setCustomUserClaims: vi.fn(async () => undefined),
}));

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => authMock }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { handleRoleWrite, hasRoleAccessChanged, revokeSessionsForRole } from "./onRolWrite";
import { syncUsuarioSistemaAccess } from "./onUsuarioSistemaWrite";

const activeGuide = { activo: true, rol: "guia", guiaId: "g1" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("syncUsuarioSistemaAccess", () => {
  it("disables the auth account and revokes tokens when the user is deactivated", async () => {
    await syncUsuarioSistemaAccess("u1", activeGuide, { ...activeGuide, activo: false });
    expect(authMock.updateUser).toHaveBeenCalledWith("u1", { disabled: true });
    expect(authMock.revokeRefreshTokens).toHaveBeenCalledWith("u1");
    expect(authMock.setCustomUserClaims).toHaveBeenCalledWith("u1", null);
  });

  it("disables the auth account and revokes tokens when the profile is deleted", async () => {
    await syncUsuarioSistemaAccess("u1", activeGuide, undefined);
    expect(authMock.updateUser).toHaveBeenCalledWith("u1", { disabled: true });
    expect(authMock.revokeRefreshTokens).toHaveBeenCalledWith("u1");
  });

  it("treats permanently deleted profiles as inactive", async () => {
    await syncUsuarioSistemaAccess("u1", activeGuide, { ...activeGuide, eliminadoDefinitivamente: true });
    expect(authMock.updateUser).toHaveBeenCalledWith("u1", { disabled: true });
  });

  it("treats a profile without role as inactive", async () => {
    await syncUsuarioSistemaAccess("u1", activeGuide, { activo: true, rol: " " });
    expect(authMock.updateUser).toHaveBeenCalledWith("u1", { disabled: true });
  });

  it("re-enables the auth account and syncs claims when the user is reactivated", async () => {
    await syncUsuarioSistemaAccess("u1", { ...activeGuide, activo: false }, activeGuide);
    expect(authMock.updateUser).toHaveBeenCalledWith("u1", { disabled: false });
    expect(authMock.setCustomUserClaims).toHaveBeenCalledWith("u1", { rol: "guia", guiaId: "g1" });
    expect(authMock.revokeRefreshTokens).not.toHaveBeenCalled();
  });

  it("revokes tokens and refreshes claims when the role changes", async () => {
    await syncUsuarioSistemaAccess("u1", activeGuide, { ...activeGuide, rol: "operador" });
    expect(authMock.setCustomUserClaims).toHaveBeenCalledWith("u1", { rol: "operador", guiaId: "g1" });
    expect(authMock.revokeRefreshTokens).toHaveBeenCalledWith("u1");
    expect(authMock.updateUser).not.toHaveBeenCalled();
  });

  it("only syncs claims when unrelated fields change", async () => {
    await syncUsuarioSistemaAccess("u1", activeGuide, { ...activeGuide, nombre: "Otro" });
    expect(authMock.revokeRefreshTokens).not.toHaveBeenCalled();
    expect(authMock.updateUser).not.toHaveBeenCalled();
  });

  it("ignores accounts that no longer exist in auth", async () => {
    authMock.updateUser.mockRejectedValueOnce({ code: "auth/user-not-found" });
    await expect(syncUsuarioSistemaAccess("u1", activeGuide, undefined)).resolves.toBeUndefined();
  });
});

describe("hasRoleAccessChanged", () => {
  const base = { activo: true, restringeToursAsignados: false, permisos: { tours: { view: true, update: false } } };

  it("is false for new roles and unrelated edits", () => {
    expect(hasRoleAccessChanged(undefined, base)).toBe(false);
    expect(hasRoleAccessChanged(base, { ...base, nombre: "Nuevo nombre" })).toBe(false);
  });

  it("ignores key ordering inside permissions", () => {
    const reordered = { ...base, permisos: { tours: { update: false, view: true } } };
    expect(hasRoleAccessChanged(base, reordered)).toBe(false);
  });

  it("detects deactivation, deletion, permission and scope changes", () => {
    expect(hasRoleAccessChanged(base, { ...base, activo: false })).toBe(true);
    expect(hasRoleAccessChanged(base, undefined)).toBe(true);
    expect(hasRoleAccessChanged(base, { ...base, permisos: { tours: { view: true, update: true } } })).toBe(true);
    expect(hasRoleAccessChanged(base, { ...base, restringeToursAsignados: true })).toBe(true);
  });

  it("detects verFinanzas changes in both directions", () => {
    expect(hasRoleAccessChanged(base, { ...base, verFinanzas: true })).toBe(true);
    expect(hasRoleAccessChanged({ ...base, verFinanzas: true }, base)).toBe(true);
    expect(hasRoleAccessChanged({ ...base, verFinanzas: false }, base)).toBe(false);
  });
});

describe("revokeSessionsForRole", () => {
  it("revokes every user of the role across several pages", async () => {
    const seed: Record<string, Record<string, unknown>> = {};
    for (let index = 0; index < 450; index += 1) {
      seed[`usuarios_sistema/member-${String(index).padStart(4, "0")}`] = { rol: "guia", activo: true };
    }
    seed["usuarios_sistema/other"] = { rol: "operador", activo: true };
    fakeAdminDb.reset(seed);

    const revoked = await revokeSessionsForRole("guia");

    expect(revoked).toBe(450);
    expect(authMock.revokeRefreshTokens).toHaveBeenCalledTimes(450);
    expect(authMock.revokeRefreshTokens).not.toHaveBeenCalledWith("other");
  });

  it("returns zero when nobody has the role", async () => {
    fakeAdminDb.reset({ "usuarios_sistema/a": { rol: "operador" } });
    await expect(revokeSessionsForRole("guia")).resolves.toBe(0);
  });
});

describe("handleRoleWrite", () => {
  beforeEach(() => {
    fakeAdminDb.reset({ "usuarios_sistema/a": { rol: "guia" }, "usuarios_sistema/b": { rol: "guia" } });
  });

  it("revokes sessions when the role is deactivated", async () => {
    await handleRoleWrite("guia", { activo: true, permisos: {} }, { activo: false, permisos: {} });
    expect(authMock.revokeRefreshTokens).toHaveBeenCalledTimes(2);
  });

  it("does not touch sessions for cosmetic edits", async () => {
    await handleRoleWrite("guia", { activo: true, permisos: {}, nombre: "A" }, { activo: true, permisos: {}, nombre: "B" });
    expect(authMock.revokeRefreshTokens).not.toHaveBeenCalled();
  });

  it("does not write to firestore, so it cannot retrigger itself", async () => {
    const writeSpy = vi.spyOn(fakeAdminDb, "write");
    await handleRoleWrite("guia", { activo: true }, { activo: false });
    expect(writeSpy).not.toHaveBeenCalled();
    writeSpy.mockRestore();
  });
});
