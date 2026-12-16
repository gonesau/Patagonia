import { describe, expect, it, vi } from "vitest";
import {
  SessionError,
  decideProtectedRoute,
  resolveHomeRoute,
  resolveSessionProfile,
  type SessionProfileDeps,
} from "@/auth/authSession";
import type { UsuarioSistema } from "@/types/usuario.types";

const activeAdmin: UsuarioSistema = {
  id: "uid-1",
  email: "admin@test.com",
  nombre: "Admin",
  rol: "admin",
  activo: true,
  creadoEn: new Date("2026-01-01"),
};

const fastOptions = {
  maxProfileAttempts: 3,
  profileRetryDelayMs: 1,
  maxRoleSyncAttempts: 3,
  roleSyncDelayMs: 1,
};

function buildDeps(overrides: Partial<SessionProfileDeps> = {}): SessionProfileDeps {
  return {
    fetchProfile: vi.fn().mockResolvedValue(activeAdmin),
    refreshTokenRole: vi.fn().mockResolvedValue("admin"),
    wait: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("resolveSessionProfile", () => {
  it("devuelve el perfil cuando aparece en un reintento posterior", async () => {
    const fetchProfile = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(activeAdmin);
    const deps = buildDeps({ fetchProfile });

    await expect(resolveSessionProfile(deps, fastOptions)).resolves.toEqual(activeAdmin);
    expect(fetchProfile).toHaveBeenCalledTimes(3);
  });

  it("falla como no autorizado cuando el perfil nunca existe", async () => {
    const deps = buildDeps({ fetchProfile: vi.fn().mockResolvedValue(null) });

    await expect(resolveSessionProfile(deps, fastOptions)).rejects.toMatchObject({
      code: "profile-not-found",
    });
    expect(deps.fetchProfile).toHaveBeenCalledTimes(fastOptions.maxProfileAttempts);
  });

  it("rechaza un perfil inactivo sin reintentar", async () => {
    const deps = buildDeps({ fetchProfile: vi.fn().mockResolvedValue({ ...activeAdmin, activo: false }) });

    await expect(resolveSessionProfile(deps, fastOptions)).rejects.toMatchObject({ code: "profile-inactive" });
    expect(deps.fetchProfile).toHaveBeenCalledTimes(1);
    expect(deps.refreshTokenRole).not.toHaveBeenCalled();
  });

  it("convierte un error de lectura en un mensaje seguro", async () => {
    const deps = buildDeps({ fetchProfile: vi.fn().mockRejectedValue(new Error("permission-denied raw")) });

    const error = await resolveSessionProfile(deps, fastOptions).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SessionError);
    expect((error as SessionError).code).toBe("profile-load-failed");
    expect((error as SessionError).message).not.toContain("raw");
  });

  it("permite el acceso cuando el token aún no tiene claim de rol", async () => {
    const deps = buildDeps({ refreshTokenRole: vi.fn().mockResolvedValue(null) });

    await expect(resolveSessionProfile(deps, fastOptions)).resolves.toEqual(activeAdmin);
  });

  it("espera a que el claim se sincronice cuando el desajuste es transitorio", async () => {
    const refreshTokenRole = vi.fn().mockResolvedValueOnce("guia").mockResolvedValueOnce("admin");
    const deps = buildDeps({ refreshTokenRole });

    await expect(resolveSessionProfile(deps, fastOptions)).resolves.toEqual(activeAdmin);
    expect(refreshTokenRole).toHaveBeenCalledTimes(2);
  });

  it("falla cuando el claim sigue sin coincidir tras los reintentos", async () => {
    const deps = buildDeps({ refreshTokenRole: vi.fn().mockResolvedValue("guia") });

    await expect(resolveSessionProfile(deps, fastOptions)).rejects.toMatchObject({ code: "role-mismatch" });
    expect(deps.refreshTokenRole).toHaveBeenCalledTimes(fastOptions.maxRoleSyncAttempts);
  });
});

describe("decideProtectedRoute", () => {
  it("espera mientras la sesión carga, aunque no haya rol", () => {
    expect(decideProtectedRoute("loading", null)).toBe("loading");
  });

  it("envía al login sin sesión", () => {
    expect(decideProtectedRoute("unauthenticated", null)).toBe("login");
  });

  it("deniega roles no permitidos y permite los válidos", () => {
    expect(decideProtectedRoute("authenticated", "guia", { allowedRoles: ["admin"] })).toBe("denied");
    expect(decideProtectedRoute("authenticated", "admin", { allowedRoles: ["admin"] })).toBe("allow");
    expect(decideProtectedRoute("authenticated", "operador")).toBe("allow");
    expect(decideProtectedRoute("authenticated", "operador", { hasPermission: false })).toBe("denied");
    expect(decideProtectedRoute("authenticated", "operador", { hasPermission: true })).toBe("allow");
  });
});

describe("resolveHomeRoute", () => {
  it("no redirige al login mientras la sesión carga", () => {
    expect(resolveHomeRoute("loading", null)).toBeNull();
  });

  it("usa la ruta por rol cuando la sesión está autenticada", () => {
    expect(resolveHomeRoute("authenticated", "admin")).toBe("/dashboard");
    expect(resolveHomeRoute("authenticated", "guia")).toBe("/calendario");
  });

  it("envía al login sin sesión", () => {
    expect(resolveHomeRoute("unauthenticated", null)).toBe("/login");
  });
});
