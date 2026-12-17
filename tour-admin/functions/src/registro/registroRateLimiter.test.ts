import { describe, expect, it, vi } from "vitest";
import { crearRateLimitRepositoryEnMemoria, type RateLimitRepository } from "./rateLimitRepository.js";
import type { RegistroLogger } from "./registroLogger.js";
import {
  calcularClaveRateLimit,
  crearLimitadorRegistro,
  POLITICAS_RATE_LIMIT,
  RateLimitRechazoError,
  VENTANA_RATE_LIMIT_MS,
  type RutaRegistro,
} from "./registroRateLimiter.js";

const ahora = new Date("2026-09-08T12:00:00.000Z");

function loggerSilencioso(): RegistroLogger & { warn: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> } {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function repositorioQueFalla(): RateLimitRepository {
  return {
    async incrementar() {
      throw new Error("firestore caido con detalle interno");
    },
  };
}

async function consumirVeces(
  limitador: ReturnType<typeof crearLimitadorRegistro>,
  ruta: RutaRegistro,
  ip: string,
  veces: number,
  instante = ahora,
): Promise<void> {
  for (let intento = 0; intento < veces; intento += 1) {
    await limitador.consumir(ruta, ip, instante);
  }
}

describe("calcularClaveRateLimit", () => {
  it("genera un hash sha256 estable que no expone la IP", () => {
    const clave = calcularClaveRateLimit("resolver", "203.0.113.7", 5);
    expect(clave).toMatch(/^[0-9a-f]{64}$/);
    expect(clave).not.toContain("203");
    expect(calcularClaveRateLimit("resolver", "203.0.113.7", 5)).toBe(clave);
  });

  it("separa por ruta, IP y ventana", () => {
    const base = calcularClaveRateLimit("resolver", "203.0.113.7", 5);
    expect(calcularClaveRateLimit("completar", "203.0.113.7", 5)).not.toBe(base);
    expect(calcularClaveRateLimit("resolver", "203.0.113.8", 5)).not.toBe(base);
    expect(calcularClaveRateLimit("resolver", "203.0.113.7", 6)).not.toBe(base);
  });
});

describe("crearLimitadorRegistro", () => {
  it("permite hasta el maximo de la ruta y rechaza el siguiente intento", async () => {
    const limitador = crearLimitadorRegistro({ repo: crearRateLimitRepositoryEnMemoria(), logger: loggerSilencioso() });
    const maximo = POLITICAS_RATE_LIMIT.completar.maximo;
    await consumirVeces(limitador, "completar", "1.1.1.1", maximo);
    await expect(limitador.consumir("completar", "1.1.1.1", ahora)).rejects.toMatchObject({ motivo: "excedido" });
  });

  it("aplica un limite menor a las rutas de identidad", () => {
    expect(POLITICAS_RATE_LIMIT.enlazar.maximo).toBeLessThan(POLITICAS_RATE_LIMIT.completar.maximo);
    expect(POLITICAS_RATE_LIMIT.resolver.maximo).toBeLessThan(POLITICAS_RATE_LIMIT.consultar.maximo);
  });

  it("cuenta por separado cada IP y cada ruta", async () => {
    const limitador = crearLimitadorRegistro({ repo: crearRateLimitRepositoryEnMemoria(), logger: loggerSilencioso() });
    await consumirVeces(limitador, "enlazar", "1.1.1.1", POLITICAS_RATE_LIMIT.enlazar.maximo);
    await expect(limitador.consumir("enlazar", "1.1.1.1", ahora)).rejects.toBeInstanceOf(RateLimitRechazoError);
    await expect(limitador.consumir("enlazar", "2.2.2.2", ahora)).resolves.toBeUndefined();
    await expect(limitador.consumir("consultar", "1.1.1.1", ahora)).resolves.toBeUndefined();
  });

  it("reinicia el conteo al cambiar de ventana", async () => {
    const limitador = crearLimitadorRegistro({ repo: crearRateLimitRepositoryEnMemoria(), logger: loggerSilencioso() });
    await consumirVeces(limitador, "resolver", "1.1.1.1", POLITICAS_RATE_LIMIT.resolver.maximo);
    await expect(limitador.consumir("resolver", "1.1.1.1", ahora)).rejects.toBeInstanceOf(RateLimitRechazoError);
    const siguienteVentana = new Date(ahora.getTime() + VENTANA_RATE_LIMIT_MS);
    await expect(limitador.consumir("resolver", "1.1.1.1", siguienteVentana)).resolves.toBeUndefined();
  });

  it("guarda solo hashes y una expiracion posterior al fin de la ventana", async () => {
    const entradas: Array<{ claveHash: string; expiraEn: Date }> = [];
    const repo: RateLimitRepository = {
      async incrementar(input) {
        entradas.push(input);
        return 1;
      },
    };
    await crearLimitadorRegistro({ repo, logger: loggerSilencioso() }).consumir("consultar", "9.9.9.9", ahora);
    const finDeVentana = (Math.floor(ahora.getTime() / VENTANA_RATE_LIMIT_MS) + 1) * VENTANA_RATE_LIMIT_MS;
    expect(entradas[0]?.claveHash).toMatch(/^[0-9a-f]{64}$/);
    expect(entradas[0]?.expiraEn.getTime()).toBeGreaterThan(finDeVentana);
  });

  it("falla abierto con log en rutas generales cuando el repositorio falla", async () => {
    const logger = loggerSilencioso();
    const limitador = crearLimitadorRegistro({ repo: repositorioQueFalla(), logger });
    await expect(limitador.consumir("completar", "1.1.1.1", ahora)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(
      "registro.rate_limit.fallo_contador",
      expect.objectContaining({ ruta: "completar", failClosed: false }),
    );
  });

  it.each<RutaRegistro>(["enlazar", "resolver"])("falla cerrado en la ruta de identidad %s", async (ruta) => {
    const logger = loggerSilencioso();
    const limitador = crearLimitadorRegistro({ repo: repositorioQueFalla(), logger });
    await expect(limitador.consumir(ruta, "1.1.1.1", ahora)).rejects.toMatchObject({ motivo: "no_disponible" });
    expect(logger.error).toHaveBeenCalled();
  });

  it("no incluye la IP en los logs", async () => {
    const logger = loggerSilencioso();
    const limitador = crearLimitadorRegistro({ repo: crearRateLimitRepositoryEnMemoria(), logger });
    await consumirVeces(limitador, "enlazar", "198.51.100.23", POLITICAS_RATE_LIMIT.enlazar.maximo + 1).catch(() => undefined);
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain("198.51.100.23");
  });
});
