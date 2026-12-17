import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallableRequest } from "firebase-functions/v2/https";

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("./firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { assertActiveUserWithPermission, assertTourScope, loadUserRole } from "./authorization";

function buildRequest(uid?: string): CallableRequest {
  return { auth: uid ? { uid, token: {} } : undefined, data: {} } as unknown as CallableRequest;
}

function activeUser(overrides: Record<string, unknown> = {}) {
  return { activo: true, rol: "editor", guiaId: null, ...overrides };
}

function role(overrides: Record<string, unknown> = {}) {
  return {
    nombre: "Editor",
    activo: true,
    restringeToursAsignados: false,
    permisos: { tours: { view: true, update: true } },
    ...overrides,
  };
}

async function expectDenied(promise: Promise<unknown>, code = "permission-denied"): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code });
}

describe("assertActiveUserWithPermission", () => {
  beforeEach(() => {
    fakeAdminDb.reset({
      "usuarios_sistema/u1": activeUser(),
      "roles/editor": role(),
    });
  });

  it("rejects unauthenticated requests", async () => {
    await expectDenied(assertActiveUserWithPermission(buildRequest(), "tours", "update"), "unauthenticated");
  });

  it("returns the caller context when the permission is granted", async () => {
    const caller = await assertActiveUserWithPermission(buildRequest("u1"), "tours", "update");
    expect(caller).toMatchObject({ uid: "u1", roleId: "editor", guiaId: null });
  });

  it("rejects users without a system profile", async () => {
    await expectDenied(assertActiveUserWithPermission(buildRequest("ghost"), "tours", "update"));
  });

  it("rejects deactivated users", async () => {
    fakeAdminDb.reset({ "usuarios_sistema/u1": activeUser({ activo: false }), "roles/editor": role() });
    await expectDenied(assertActiveUserWithPermission(buildRequest("u1"), "tours", "update"));
  });

  it("does not fall back to default roles when the role document is missing", async () => {
    fakeAdminDb.reset({ "usuarios_sistema/u1": activeUser({ rol: "admin" }) });
    await expectDenied(assertActiveUserWithPermission(buildRequest("u1"), "tours", "update"));
  });

  it("does not grant default permissions when the role document has no permisos", async () => {
    fakeAdminDb.reset({
      "usuarios_sistema/u1": activeUser({ rol: "admin" }),
      "roles/admin": { nombre: "Administrador", activo: true },
    });
    await expectDenied(assertActiveUserWithPermission(buildRequest("u1"), "tours", "update"));
  });

  it("rejects inactive roles", async () => {
    fakeAdminDb.reset({ "usuarios_sistema/u1": activeUser(), "roles/editor": role({ activo: false }) });
    await expectDenied(assertActiveUserWithPermission(buildRequest("u1"), "tours", "update"));
  });

  it("rejects missing permissions with a generic message", async () => {
    await expect(assertActiveUserWithPermission(buildRequest("u1"), "usuarios", "create")).rejects.toMatchObject({
      code: "permission-denied",
      message: "No tienes permisos para realizar esta acción.",
    });
  });

  it("rejects mutations when the role lacks the view permission", async () => {
    fakeAdminDb.reset({
      "usuarios_sistema/u1": activeUser(),
      "roles/editor": role({ permisos: { tours: { update: true } } }),
    });
    await expectDenied(assertActiveUserWithPermission(buildRequest("u1"), "tours", "update"));
  });
});

describe("tour scope", () => {
  const restrictedRole = role({ restringeToursAsignados: true });

  beforeEach(() => {
    fakeAdminDb.reset({
      "usuarios_sistema/guide": activeUser({ guiaId: "g1" }),
      "usuarios_sistema/noguide": activeUser(),
      "usuarios_sistema/free": activeUser({ rol: "free" }),
      "roles/editor": restrictedRole,
      "roles/free": role(),
      "tours/own": { guiaId: "g1" },
      "tours/shared": { guiaId: "g9", guiaIds: ["g2", "g1"] },
      "tours/other": { guiaId: "g9" },
    });
  });

  it("allows a restricted guide to act on a tour assigned through guiaId", async () => {
    await expect(
      assertActiveUserWithPermission(buildRequest("guide"), "tours", "update", { tourId: "own" }),
    ).resolves.toMatchObject({ uid: "guide" });
  });

  it("allows a restricted guide to act on a tour assigned through guiaIds", async () => {
    await expect(
      assertActiveUserWithPermission(buildRequest("guide"), "tours", "update", { tourId: "shared" }),
    ).resolves.toMatchObject({ uid: "guide" });
  });

  it("rejects a restricted guide on a tour assigned to someone else", async () => {
    await expectDenied(assertActiveUserWithPermission(buildRequest("guide"), "tours", "update", { tourId: "other" }));
  });

  it("fails closed when the restricted user has no guiaId", async () => {
    await expectDenied(assertActiveUserWithPermission(buildRequest("noguide"), "tours", "update", { tourId: "own" }));
  });

  it("rejects restricted users for tours that do not exist", async () => {
    await expectDenied(assertActiveUserWithPermission(buildRequest("guide"), "tours", "update", { tourId: "nope" }));
  });

  it("does not restrict roles without restringeToursAsignados", async () => {
    await expect(
      assertActiveUserWithPermission(buildRequest("free"), "tours", "update", { tourId: "other" }),
    ).resolves.toMatchObject({ uid: "free" });
  });

  it("rejects an empty tourId instead of skipping the scope check", async () => {
    await expectDenied(
      assertActiveUserWithPermission(buildRequest("guide"), "tours", "update", { tourId: " " }),
      "invalid-argument",
    );
  });

  it("exposes assertTourScope for callers that already loaded the role", async () => {
    const loaded = await loadUserRole("guide");
    await expect(assertTourScope({ uid: "guide", ...loaded }, "own")).resolves.toBeUndefined();
    await expectDenied(assertTourScope({ uid: "guide", ...loaded }, "other"));
  });
});
