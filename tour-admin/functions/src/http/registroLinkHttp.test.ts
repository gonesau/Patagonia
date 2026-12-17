import type { CallableRequest } from "firebase-functions/v2/https";
import { HttpsError } from "firebase-functions/v2/https";
import { describe, expect, it, vi } from "vitest";

vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import { MENSAJE_PERFIL_EXISTENTE } from "../domain/registroIdentidad";
import { RegistroNegocioError } from "../registro/registroLinkCore";
import { IP_DESCONOCIDA, RateLimitRechazoError, type LimitadorRegistro } from "../registro/registroRateLimiter";
import { aHttpsError, exigirRateLimit, exigirRateLimitPorLink, ipDe } from "./registroLinkHttp";

interface RawRequestFalso {
  ip?: string;
  headers?: Record<string, string | string[]>;
  socket?: { remoteAddress?: string };
}

function solicitud(rawRequest: RawRequestFalso): CallableRequest {
  return { rawRequest } as unknown as CallableRequest;
}

describe("ipDe", () => {
  it("toma la entrada mas a la derecha de X-Forwarded-For e ignora las falsificadas a la izquierda", () => {
    const request = solicitud({ ip: "9.9.9.9", headers: { "x-forwarded-for": "1.1.1.1, 2.2.2.2, 203.0.113.9" } });
    expect(ipDe(request)).toBe("203.0.113.9");
  });

  it("no confia en request.ip aunque exista", () => {
    const request = solicitud({ ip: "9.9.9.9", headers: { "x-forwarded-for": "203.0.113.9" } });
    expect(ipDe(request)).toBe("203.0.113.9");
  });

  it("dos clientes con distinta cabecera inicial falsificada comparten la misma IP real", () => {
    const primero = solicitud({ headers: { "x-forwarded-for": "10.0.0.1, 203.0.113.9" } });
    const segundo = solicitud({ headers: { "x-forwarded-for": "10.0.0.2, 203.0.113.9" } });
    expect(ipDe(primero)).toBe(ipDe(segundo));
  });

  it("omite entradas que no son una IP valida, tomando la valida mas a la derecha", () => {
    const request = solicitud({ headers: { "x-forwarded-for": "198.51.100.4, 203.0.113.9, basura" } });
    expect(ipDe(request)).toBe("203.0.113.9");
  });

  it("acepta IPv6 y cabeceras repetidas", () => {
    expect(ipDe(solicitud({ headers: { "x-forwarded-for": "1.1.1.1, 2001:db8::7" } }))).toBe("2001:db8::7");
    expect(ipDe(solicitud({ headers: { "x-forwarded-for": ["1.1.1.1", "203.0.113.9"] } }))).toBe("203.0.113.9");
  });

  it("recurre a la direccion del socket cuando no hay una IP valida en la cabecera", () => {
    expect(ipDe(solicitud({ headers: {}, socket: { remoteAddress: "192.0.2.50" } }))).toBe("192.0.2.50");
    expect(
      ipDe(solicitud({ headers: { "x-forwarded-for": "no-es-ip" }, socket: { remoteAddress: "192.0.2.50" } })),
    ).toBe("192.0.2.50");
  });

  it("usa el cubo compartido cuando no hay ninguna IP valida", () => {
    expect(ipDe(solicitud({ headers: {} }))).toBe(IP_DESCONOCIDA);
    expect(ipDe(solicitud({ headers: { "x-forwarded-for": "basura" }, socket: { remoteAddress: "no-ip" } }))).toBe(
      IP_DESCONOCIDA,
    );
    expect(ipDe({} as unknown as CallableRequest)).toBe(IP_DESCONOCIDA);
  });
});

describe("exigirRateLimit", () => {
  function limitadorQue(error?: unknown): LimitadorRegistro & { consumir: ReturnType<typeof vi.fn> } {
    return { consumir: vi.fn(async () => { if (error) { throw error; } }) };
  }

  it("consume el cupo de la ruta con la IP confiable", async () => {
    const limitador = limitadorQue();
    await exigirRateLimit(solicitud({ ip: "9.9.9.9", headers: { "x-forwarded-for": "8.8.8.8, 203.0.113.9" } }), "enlazar", limitador);
    expect(limitador.consumir).toHaveBeenCalledWith("enlazar", "203.0.113.9");
  });

  it("consume el cupo del cubo compartido cuando no se puede determinar la IP", async () => {
    const limitador = limitadorQue();
    await exigirRateLimit(solicitud({}), "crear", limitador);
    expect(limitador.consumir).toHaveBeenCalledWith("crear", IP_DESCONOCIDA);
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

describe("exigirRateLimitPorLink", () => {
  it("consume el cupo del link con el token como sujeto", async () => {
    const limitador: LimitadorRegistro = { consumir: vi.fn(async () => undefined) };
    await exigirRateLimitPorLink("tok-1", limitador);
    expect(limitador.consumir).toHaveBeenCalledWith("crearPorLink", "tok-1");
  });

  it("responde generico al exceder el limite del link", async () => {
    const limitador: LimitadorRegistro = {
      consumir: vi.fn(async () => {
        throw new RateLimitRechazoError("excedido");
      }),
    };
    await expect(exigirRateLimitPorLink("tok-1", limitador)).rejects.toMatchObject({
      code: "resource-exhausted",
      message: "Demasiados intentos. Esperá unos minutos.",
    });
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
