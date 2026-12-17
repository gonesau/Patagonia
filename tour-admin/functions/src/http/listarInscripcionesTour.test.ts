import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallableRequest } from "firebase-functions/v2/https";

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { listarInscripcionesTourHandler, removeFinancialFields } from "./listarInscripcionesTour";

const FINANCIAL_FIELDS = ["montoTotal", "montoPagado", "montoCobrado", "montoDevuelto", "estadoPago"];

function buildRequest(uid: string | undefined, data: unknown): CallableRequest {
  return { auth: uid ? { uid, token: {} } : undefined, data } as unknown as CallableRequest;
}

function seedDatabase(): void {
  fakeAdminDb.reset({
    "usuarios_sistema/guide": { activo: true, rol: "guide", guiaId: "g1" },
    "usuarios_sistema/operator": { activo: true, rol: "operator" },
    "usuarios_sistema/accountant": { activo: true, rol: "accountant" },
    "usuarios_sistema/noTours": { activo: true, rol: "noTours" },
    "roles/guide": { activo: true, restringeToursAsignados: true, permisos: { tours: { view: true } } },
    "roles/operator": { activo: true, permisos: { tours: { view: true } } },
    "roles/accountant": { activo: true, verFinanzas: true, permisos: { tours: { view: true } } },
    "roles/noTours": { activo: true, permisos: { vagos: { view: true } } },
    "tours/t1": { nombre: "Volcan", guiaId: "g1" },
    "tours/t2": { nombre: "Playa", guiaId: "g2" },
    "tours/t1/inscripciones/i1": {
      vagoId: "v1",
      vagoNombre: "Ana Lopez",
      estado: "confirmado",
      montoTotal: 100,
      montoPagado: 40,
      montoCobrado: 40,
      montoDevuelto: 0,
      estadoPago: "parcial",
      inscritoEn: { toDate: () => new Date("2026-01-02T03:04:05.000Z") },
    },
    "tours/t1/inscripciones/i2": { vagoId: "v2", vagoNombre: "Luis Perez", estado: "inscrito", montoTotal: 80 },
    "tours/t2/inscripciones/i3": { vagoId: "v3", vagoNombre: "Otro", estado: "inscrito", montoTotal: 50 },
  });
}

function itemById(result: { items: Array<Record<string, unknown>> }, id: string): Record<string, unknown> {
  const item = result.items.find((candidate) => candidate.id === id);
  if (!item) {
    throw new Error(`Item ${id} not found`);
  }
  return item;
}

describe("listarInscripcionesTourHandler authorization", () => {
  beforeEach(seedDatabase);

  it("rejects unauthenticated callers", async () => {
    await expect(listarInscripcionesTourHandler(buildRequest(undefined, { tourId: "t1" }))).rejects.toMatchObject({
      code: "unauthenticated",
    });
  });

  it("rejects users without tours.view", async () => {
    await expect(listarInscripcionesTourHandler(buildRequest("noTours", { tourId: "t1" }))).rejects.toMatchObject({
      code: "permission-denied",
    });
  });

  it("rejects a guide on a tour assigned to another guide", async () => {
    await expect(listarInscripcionesTourHandler(buildRequest("guide", { tourId: "t2" }))).rejects.toMatchObject({
      code: "permission-denied",
    });
  });

  it.each([undefined, "", "   ", 42, "a/b"])("rejects the malformed tourId %j", async (tourId) => {
    await expect(listarInscripcionesTourHandler(buildRequest("operator", { tourId }))).rejects.toMatchObject({
      code: "invalid-argument",
    });
  });

  it.each([0, -1, 501, 1.5, "10"])("rejects the invalid pageSize %j", async (pageSize) => {
    await expect(
      listarInscripcionesTourHandler(buildRequest("operator", { tourId: "t1", pageSize })),
    ).rejects.toMatchObject({ code: "invalid-argument" });
  });
});

describe("listarInscripcionesTourHandler sanitized view", () => {
  beforeEach(seedDatabase);

  it("removes every financial field for a guide on its own tour", async () => {
    const result = await listarInscripcionesTourHandler(buildRequest("guide", { tourId: "t1" }));

    expect(result.items.map((item) => item.id)).toEqual(["i1", "i2"]);
    for (const item of result.items) {
      for (const field of FINANCIAL_FIELDS) {
        expect(item).not.toHaveProperty(field);
      }
    }
    expect(itemById(result, "i1")).toMatchObject({ vagoId: "v1", vagoNombre: "Ana Lopez", estado: "confirmado" });
  });

  it("removes financial fields for an unrestricted role without verFinanzas", async () => {
    const result = await listarInscripcionesTourHandler(buildRequest("operator", { tourId: "t2" }));

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).not.toHaveProperty("montoTotal");
  });

  it("keeps the financial fields for a role with verFinanzas", async () => {
    const result = await listarInscripcionesTourHandler(buildRequest("accountant", { tourId: "t1" }));

    expect(itemById(result, "i1")).toMatchObject({ montoTotal: 100, montoPagado: 40, estadoPago: "parcial" });
  });

  it("serializes timestamps as ISO strings so the payload is JSON safe", async () => {
    const result = await listarInscripcionesTourHandler(buildRequest("guide", { tourId: "t1" }));

    expect(itemById(result, "i1").inscritoEn).toBe("2026-01-02T03:04:05.000Z");
  });

  it("limits the page size and reports when there are more items", async () => {
    const result = await listarInscripcionesTourHandler(buildRequest("guide", { tourId: "t1", pageSize: 1 }));

    expect(result.items).toHaveLength(1);
    expect(result.hasMore).toBe(true);
  });

  it("reports no more items when everything fits in the page", async () => {
    const result = await listarInscripcionesTourHandler(buildRequest("guide", { tourId: "t1" }));

    expect(result.hasMore).toBe(false);
  });
});

describe("removeFinancialFields", () => {
  it("does not mutate its input", () => {
    const original = { vagoId: "v1", montoTotal: 10, estadoPago: "pendiente" };

    const sanitized = removeFinancialFields(original);

    expect(sanitized).toEqual({ vagoId: "v1" });
    expect(original).toHaveProperty("montoTotal");
  });
});
