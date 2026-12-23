import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallableRequest } from "firebase-functions/v2/https";
import { HttpsError } from "firebase-functions/v2/https";

const mocks = vi.hoisted(() => ({
  obtenerTour: vi.fn(),
  crearLink: vi.fn(),
  listarInscripciones: vi.fn(),
  listarLinks: vi.fn(),
  obtenerLink: vi.fn(),
  revocarLink: vi.fn(),
  buscarCandidatos: vi.fn(),
  obtenerDatosPago: vi.fn(),
  guardarPreferenciaPago: vi.fn(),
  ejecutarCompletar: vi.fn(),
  exigirRateLimit: vi.fn(),
  exigirRateLimitPorLink: vi.fn(),
  obtenerInscripcion: vi.fn(),
}));

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));
vi.mock("../registro/firestoreRegistroRepositorio.js", () => ({
  firestoreRegistroRepositorio: {
    obtenerTour: mocks.obtenerTour,
    crearLink: mocks.crearLink,
    listarInscripciones: mocks.listarInscripciones,
    obtenerInscripcion: mocks.obtenerInscripcion,
    listarLinks: mocks.listarLinks,
    obtenerLink: mocks.obtenerLink,
    revocarLink: mocks.revocarLink,
    buscarCandidatos: mocks.buscarCandidatos,
    obtenerDatosPago: mocks.obtenerDatosPago,
    guardarPreferenciaPago: mocks.guardarPreferenciaPago,
    ejecutarCompletar: mocks.ejecutarCompletar,
  },
}));
vi.mock("./registroLinkHttp.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./registroLinkHttp.js")>()),
  exigirRateLimit: mocks.exigirRateLimit,
  exigirRateLimitPorLink: mocks.exigirRateLimitPorLink,
}));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import {
  completarRegistroLinkCallable,
  consultarLinkRegistroCallable,
  crearLinkRegistroCallable,
  listarLinksRegistro,
  registrarPreferenciaPagoCallable,
  resolverIdentidadRegistroCallable,
  revocarLinkRegistro,
} from "./registroLinkCallables";

const DIA_MS = 24 * 60 * 60 * 1000;

function buildRequest(uid: string | undefined, data: unknown): CallableRequest {
  return { auth: uid ? { uid, token: {} } : undefined, data } as unknown as CallableRequest;
}

function seedDatabase(): void {
  fakeAdminDb.reset({
    "usuarios_sistema/admin": { activo: true, rol: "manager" },
    "usuarios_sistema/guide": { activo: true, rol: "guide", guiaId: "g1" },
    "roles/manager": { activo: true, permisos: { tours: { view: true, update: true } } },
    "roles/guide": {
      activo: true,
      restringeToursAsignados: true,
      permisos: { tours: { view: true, update: true } },
    },
    "tours/t1": { nombre: "Volcan", guiaId: "g1" },
    "tours/t2": { nombre: "Playa", guiaId: "g2" },
  });
}

function tourDisponible(id: string) {
  return {
    id,
    nombre: "Volcan",
    fechaInicio: new Date(Date.now() + 30 * DIA_MS),
    cupoMaximo: 10,
    cancelado: false,
    eliminado: false,
  };
}

function linkPendiente(tourId = "t1") {
  return {
    token: "tok",
    tourId,
    estado: "pendiente",
    expiraEn: new Date(Date.now() + 7 * DIA_MS),
    creadoPor: "admin",
    creadoEn: new Date(),
  };
}

describe("registroLinkCallables authorization", () => {
  beforeEach(() => {
    seedDatabase();
    vi.resetAllMocks();
    mocks.obtenerTour.mockImplementation(async (id: string) => tourDisponible(id));
    mocks.listarInscripciones.mockResolvedValue([]);
    mocks.crearLink.mockResolvedValue(undefined);
    mocks.listarLinks.mockResolvedValue([]);
  });

  it("crearLinkRegistroCallable rejects unauthenticated", async () => {
    await expect(crearLinkRegistroCallable.run(buildRequest(undefined, { tourId: "t1" }))).rejects.toMatchObject({
      code: "unauthenticated",
    });
    expect(mocks.crearLink).not.toHaveBeenCalled();
  });

  it("crearLinkRegistroCallable requires tours.update permission", async () => {
    fakeAdminDb.reset({
      "usuarios_sistema/viewer": { activo: true, rol: "viewer" },
      "roles/viewer": { activo: true, permisos: { tours: { view: true } } },
      "tours/t1": { nome: "Volcan" },
    });
    await expect(crearLinkRegistroCallable.run(buildRequest("viewer", { tourId: "t1" }))).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(mocks.crearLink).not.toHaveBeenCalled();
  });

  it("crearLinkRegistroCallable validates tourId", async () => {
    for (const tourId of [undefined, "", "   ", 42, "a/b"]) {
      await expect(crearLinkRegistroCallable.run(buildRequest("admin", { tourId }))).rejects.toMatchObject({
        code: "invalid-argument",
      });
    }
  });

  it("crearLinkRegistroCallable respects guide tour scope", async () => {
    await expect(crearLinkRegistroCallable.run(buildRequest("guide", { tourId: "t2" }))).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(mocks.crearLink).not.toHaveBeenCalled();
  });

  it("crearLinkRegistroCallable allows guide on assigned tour and persists the link", async () => {
    const result = (await crearLinkRegistroCallable.run(buildRequest("guide", { tourId: "t1" }))) as {
      token: string;
      expiraEnIso: string;
      advertenciaCupo: boolean;
    };

    expect(mocks.crearLink).toHaveBeenCalledTimes(1);
    expect(mocks.crearLink).toHaveBeenCalledWith(
      expect.objectContaining({ token: result.token, tourId: "t1", estado: "pendiente", creadoPor: "guide" }),
    );
    expect(result.token).toBeTruthy();
    expect(new Date(result.expiraEnIso).getTime()).toBeGreaterThan(Date.now());
    expect(result.advertenciaCupo).toBe(false);
  });

  it("crearLinkRegistroCallable rejects a tour that no longer admits registrations", async () => {
    mocks.obtenerTour.mockResolvedValueOnce({ ...tourDisponible("t1"), cancelado: true });
    await expect(crearLinkRegistroCallable.run(buildRequest("admin", { tourId: "t1" }))).rejects.toMatchObject({
      code: "failed-precondition",
    });
    expect(mocks.crearLink).not.toHaveBeenCalled();
  });

  it("listarLinksRegistro requires authentication", async () => {
    await expect(listarLinksRegistro.run(buildRequest(undefined, { tourId: "t1" }))).rejects.toMatchObject({
      code: "unauthenticated",
    });
  });

  it("listarLinksRegistro requires tours.update permission", async () => {
    fakeAdminDb.reset({
      "usuarios_sistema/viewer": { activo: true, rol: "viewer" },
      "roles/viewer": { activo: true, permisos: { tours: { view: true } } },
      "tours/t1": { nome: "Volcan" },
    });
    await expect(listarLinksRegistro.run(buildRequest("viewer", { tourId: "t1" }))).rejects.toMatchObject({
      code: "permission-denied",
    });
  });

  it("listarLinksRegistro validates tourId", async () => {
    await expect(listarLinksRegistro.run(buildRequest("admin", { tourId: "" }))).rejects.toMatchObject({
      code: "invalid-argument",
    });
  });

  it("listarLinksRegistro allows authorized admin", async () => {
    const result = await listarLinksRegistro.run(buildRequest("admin", { tourId: "t1" }));
    expect(result).toHaveProperty("links");
    expect(mocks.listarLinks).toHaveBeenCalledWith("t1");
  });

  it("revocarLinkRegistro requires token", async () => {
    await expect(revocarLinkRegistro.run(buildRequest("admin", { token: "" }))).rejects.toMatchObject({
      code: "invalid-argument",
    });
  });

  it("revocarLinkRegistro rejects if link not found", async () => {
    mocks.obtenerLink.mockResolvedValueOnce(null);
    await expect(revocarLinkRegistro.run(buildRequest("admin", { token: "nonexistent" }))).rejects.toMatchObject({
      code: "not-found",
    });
  });

  it("revocarLinkRegistro checks authorization via tourId from link", async () => {
    mocks.obtenerLink.mockResolvedValueOnce({ tourId: "t2", estado: "pendiente", token: "test-token" });
    await expect(revocarLinkRegistro.run(buildRequest("guide", { token: "test-token" }))).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(mocks.revocarLink).not.toHaveBeenCalled();
  });

  it("revocarLinkRegistro allows authorized guide to revoke own tour link", async () => {
    mocks.obtenerLink.mockResolvedValueOnce({ tourId: "t1", estado: "pendiente", token: "test-token" });
    const result = await revocarLinkRegistro.run(buildRequest("guide", { token: "test-token" }));
    expect(result).toEqual({ ok: true });
    expect(mocks.revocarLink).toHaveBeenCalledWith("test-token");
  });

  it("revocarLinkRegistro rejects unauthenticated before reading repository", async () => {
    await expect(revocarLinkRegistro.run(buildRequest(undefined, { token: "test-token" }))).rejects.toMatchObject({
      code: "unauthenticated",
    });
    expect(mocks.obtenerLink).not.toHaveBeenCalled();
  });

  it("revocarLinkRegistro rejects tokens with slash path segments", async () => {
    await expect(revocarLinkRegistro.run(buildRequest("admin", { token: "a/b" }))).rejects.toMatchObject({
      code: "invalid-argument",
    });
    expect(mocks.obtenerLink).not.toHaveBeenCalled();
  });

  it("revocarLinkRegistro rejects revoking already-used link", async () => {
    mocks.obtenerLink.mockResolvedValueOnce({ tourId: "t1", estado: "usado", token: "test-token" });
    await expect(revocarLinkRegistro.run(buildRequest("admin", { token: "test-token" }))).rejects.toMatchObject({
      code: "failed-precondition",
    });
  });
});

describe("registroLinkCallables public rate limiting", () => {
  beforeEach(() => {
    seedDatabase();
    vi.resetAllMocks();
    mocks.exigirRateLimit.mockResolvedValue(undefined);
    mocks.exigirRateLimitPorLink.mockResolvedValue(undefined);
    mocks.obtenerInscripcion.mockResolvedValue({ id: "ins-1", vagoId: "v1", estado: "inscrito" });
    mocks.obtenerLink.mockResolvedValue(linkPendiente());
    mocks.obtenerTour.mockImplementation(async (id: string) => tourDisponible(id));
    mocks.listarInscripciones.mockResolvedValue([]);
    mocks.buscarCandidatos.mockResolvedValue([]);
    mocks.obtenerDatosPago.mockResolvedValue({ cuentas: [] });
  });

  function routesConsumed(): string[] {
    return mocks.exigirRateLimit.mock.calls.map((call) => call[1] as string);
  }

  it("consultar consumes only the consultar route", async () => {
    await consultarLinkRegistroCallable.run(buildRequest(undefined, { token: "tok" }));
    expect(routesConsumed()).toEqual(["consultar"]);
  });

  it("resolver consumes only the resolver route", async () => {
    await resolverIdentidadRegistroCallable.run(
      buildRequest(undefined, { token: "tok", identificador: "01234567-8", identificadorSecundario: "a@b.com" }),
    );
    expect(routesConsumed()).toEqual(["resolver"]);
  });

  it("completar with decision crear consumes the completar and crear routes plus the per-link budget", async () => {
    await completarRegistroLinkCallable
      .run(buildRequest(undefined, { token: "tok", identificador: "a@b.com", decision: "crear", datos: {} }))
      .catch(() => undefined);
    expect(routesConsumed()).toEqual(["completar", "crear"]);
    expect(mocks.exigirRateLimitPorLink).toHaveBeenCalledWith("tok");
  });

  it("completar with decision enlazar also consumes the enlazar route and not the crear budgets", async () => {
    await completarRegistroLinkCallable
      .run(buildRequest(undefined, { token: "tok", identificador: "012345678", decision: "enlazar", datos: {} }))
      .catch(() => undefined);
    expect(routesConsumed()).toEqual(["completar", "enlazar"]);
    expect(mocks.exigirRateLimitPorLink).not.toHaveBeenCalled();
  });

  it("crear is rejected before touching the repository when the per-IP crear budget is exhausted", async () => {
    mocks.exigirRateLimit.mockImplementation(async (_request: unknown, ruta: string) => {
      if (ruta === "crear") {
        throw new HttpsError("resource-exhausted", "Demasiados intentos. Esperá unos minutos.");
      }
    });
    await expect(
      completarRegistroLinkCallable.run(
        buildRequest(undefined, { token: "tok", identificador: "a@b.com", decision: "crear", datos: {} }),
      ),
    ).rejects.toMatchObject({ code: "resource-exhausted", message: "Demasiados intentos. Esperá unos minutos." });
    expect(mocks.exigirRateLimitPorLink).not.toHaveBeenCalled();
    expect(mocks.obtenerLink).not.toHaveBeenCalled();
    expect(mocks.ejecutarCompletar).not.toHaveBeenCalled();
  });

  it("crear is rejected before touching the repository when the per-link budget is exhausted or the counter is down", async () => {
    mocks.exigirRateLimitPorLink.mockRejectedValue(new HttpsError("unavailable", "No disponible."));
    await expect(
      completarRegistroLinkCallable.run(
        buildRequest(undefined, { token: "tok", identificador: "a@b.com", decision: "crear", datos: {} }),
      ),
    ).rejects.toMatchObject({ code: "unavailable" });
    expect(mocks.obtenerLink).not.toHaveBeenCalled();
    expect(mocks.ejecutarCompletar).not.toHaveBeenCalled();
  });

  it("preferencia consumes only the preferencia route", async () => {
    mocks.obtenerLink.mockResolvedValue({ ...linkPendiente(), estado: "usado", inscripcionId: "ins-1" });
    await registrarPreferenciaPagoCallable.run(buildRequest(undefined, { token: "tok", metodo: "efectivo" }));
    expect(routesConsumed()).toEqual(["preferencia"]);
    expect(mocks.guardarPreferenciaPago).toHaveBeenCalledWith({ tourId: "t1", inscripcionId: "ins-1", metodo: "efectivo" });
  });

  it("preferencia rejects a cancelled registration or tour with a business error instead of internal", async () => {
    mocks.obtenerLink.mockResolvedValue({ ...linkPendiente(), estado: "usado", inscripcionId: "ins-1" });
    mocks.obtenerInscripcion.mockResolvedValueOnce({ id: "ins-1", vagoId: "v1", estado: "cancelado" });
    await expect(
      registrarPreferenciaPagoCallable.run(buildRequest(undefined, { token: "tok", metodo: "efectivo" })),
    ).rejects.toMatchObject({ code: "invalid-argument" });

    mocks.obtenerTour.mockResolvedValueOnce({ ...tourDisponible("t1"), cancelado: true });
    await expect(
      registrarPreferenciaPagoCallable.run(buildRequest(undefined, { token: "tok", metodo: "efectivo" })),
    ).rejects.toMatchObject({ code: "failed-precondition" });
    expect(mocks.guardarPreferenciaPago).not.toHaveBeenCalled();
  });

  it("does not consume rate limit when required input is missing", async () => {
    await expect(consultarLinkRegistroCallable.run(buildRequest(undefined, { token: "" }))).rejects.toMatchObject({
      code: "invalid-argument",
    });
    expect(mocks.exigirRateLimit).not.toHaveBeenCalled();
  });

  it("stops before touching the repository when the rate limit rejects", async () => {
    mocks.exigirRateLimit.mockRejectedValue(new HttpsError("resource-exhausted", "Demasiados intentos."));
    await expect(
      completarRegistroLinkCallable.run(
        buildRequest(undefined, { token: "tok", identificador: "012345678", decision: "enlazar", datos: {} }),
      ),
    ).rejects.toMatchObject({ code: "resource-exhausted" });
    expect(mocks.obtenerLink).not.toHaveBeenCalled();
    expect(mocks.ejecutarCompletar).not.toHaveBeenCalled();
  });

  it("does not consume the enlazar route when the completar route rejects", async () => {
    mocks.exigirRateLimit.mockRejectedValueOnce(new HttpsError("resource-exhausted", "Demasiados intentos."));
    await expect(
      completarRegistroLinkCallable.run(
        buildRequest(undefined, { token: "tok", identificador: "012345678", decision: "enlazar", datos: {} }),
      ),
    ).rejects.toMatchObject({ code: "resource-exhausted" });
    expect(routesConsumed()).toEqual(["completar"]);
  });

  it("enlazar with no matching profile returns the generic failure without exposing candidates", async () => {
    const error = await completarRegistroLinkCallable
      .run(
        buildRequest(undefined, {
          token: "tok",
          identificador: "01234567-8",
          identificadorSecundario: "viajero@example.com",
          decision: "enlazar",
          datos: {},
        }),
      )
      .catch((caught: unknown) => caught as HttpsError);

    expect(error).toMatchObject({ code: "failed-precondition", details: { codigo: "VINCULACION_FALLIDA" } });
    expect(JSON.stringify((error as HttpsError).details)).not.toContain("previewNombre");
    expect(mocks.ejecutarCompletar).not.toHaveBeenCalled();
  });
});
