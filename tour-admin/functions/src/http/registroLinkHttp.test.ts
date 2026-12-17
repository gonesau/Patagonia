import type { CallableRequest } from "firebase-functions/v2/https";
import { HttpsError } from "firebase-functions/v2/https";
import { describe, expect, it, vi } from "vitest";

vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import { MENSAJE_PERFIL_EXISTENTE } from "../domain/registroIdentidad";
import { RegistroNegocioError } from "../registro/registroLinkCore";
import { RateLimitRechazoError, type LimitadorRegistro } from "../registro/registroRateLimiter";
import { aHttpsError, exigirRateLimit, ipDe } from "./registroLinkHttp";

function solicitud(rawRequest: { ip?: string; headers?: Record<string, string> }): CallableRequest {
  return { rawRequest } as unknown as CallableRequest;
}

describe("ipDe", () => {
  it("usa request.ip e ignora X-Forwarded-For falsificable", () => {
    const request = solicitud({ ip: "203.0.113.9", headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" } });
    expect(ipDe(request)).toBe("203.0.113.9");
  });

  it("usa un valor fijo cuando Express no entrega IP", () => {
    expect(ipDe(solicitud({ headers: { "x-forwarded-for": "1.2.3.4" } }))).toBe("desconocida");
  });
});

describe("exigirRateLimit", () => {
  function limitadorQue(error?: unknown): LimitadorRegistro & { consumir: ReturnType<typeof vi.fn> } {
    return { consumir: vi.fn(async () => { if (error) { throw error; } }) };
  }

  it("consume el cupo de la ruta con la IP confiable", async () => {
    const limitador = limitadorQue();
    await exigirRateLimit(solicitud({ ip: "203.0.113.9", headers: { "x-forwarded-for": "9.9.9.9" } }), "enlazar", limitador);
    expect(limitador.consumir).toHaveBeenCalledWith("enlazar", "203.0.113.9");
  });

  it("responde resource-exhausted generico al exceder el limite", async () => {
    const limitador = limitadorQue(new RateLimitRechazoError("excedido"));
    await expect(exigirRateLimit(solicitud({ ip: "1.1.1.1" }), "completar", limitador)).rejects.toMatchObject({
      code: "resource-exhausted",
      message: "Demasiados intentos. Esperá unos minutos.",
    });
  });

  it("responde unavailable generico si el contador falla cerrado", async () => {
    const limitador = limitadorQue(new RateLimitRechazoError("no_disponible"));
    const error = await exigirRateLimit(solicitud({ ip: "1.1.1.1" }), "resolver", limitador).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpsError);
    expect(error).toMatchObject({ code: "unavailable" });
    expect((error as HttpsError).message).not.toMatch(/firestore|contador/i);
  });
});

describe("aHttpsError", () => {
  it("responde con un mensaje generico ante un perfil existente sin mencionar DUI ni correo en uso", () => {
    const error = aHttpsError(new Error("REQUIERE_CONFIRMACION"));
    expect(error.code).toBe("failed-precondition");
    expect(error.message).toBe(MENSAJE_PERFIL_EXISTENTE);
    expect(error.message).not.toMatch(/Maria|DUI ya|correo ya/);
    expect(error.details).toEqual({ codigo: "REQUIERE_CONFIRMACION" });
  });

  it("mapea la vinculacion fallida a un mensaje generico", () => {
    const error = aHttpsError(new Error("VINCULACION_FALLIDA"));
    expect(error.code).toBe("failed-precondition");
    expect(error.message).toContain("No pudimos verificar");
  });

  it("oculta errores internos desconocidos", () => {
    const error = aHttpsError(new Error("PERMISSION_DENIED: detalle interno"));
    expect(error.code).toBe("internal");
    expect(error.message).not.toContain("PERMISSION_DENIED");
  });

  it("conserva el mensaje de los errores de negocio", () => {
    const error = aHttpsError(new RegistroNegocioError("TOUR_NO_DISPONIBLE", "Este tour ya no admite inscripciones."));
    expect(error.message).toBe("Este tour ya no admite inscripciones.");
  });
});
