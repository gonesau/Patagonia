import { createHash } from "node:crypto";
import type { RateLimitRepository } from "./rateLimitRepository.js";
import type { RegistroLogger } from "./registroLogger.js";

export type RutaRegistro =
  | "consultar"
  | "resolver"
  | "completar"
  | "enlazar"
  | "crear"
  | "crearPorLink"
  | "preferencia";

/** Cubo compartido cuando no se pudo determinar la IP del cliente; el limite se acota para que no sea una via de abuso. */
export const IP_DESCONOCIDA = "desconocida";
export const MAXIMO_IP_DESCONOCIDA = 5;

export interface PoliticaRateLimit {
  maximo: number;
  /** Fail-closed solo donde un fallo del contador permitiria sondear identidades sin freno. */
  failClosed: boolean;
}

export const VENTANA_RATE_LIMIT_MS = 10 * 60 * 1000;

export const POLITICAS_RATE_LIMIT: Readonly<Record<RutaRegistro, PoliticaRateLimit>> = {
  consultar: { maximo: 20, failClosed: false },
  completar: { maximo: 20, failClosed: false },
  preferencia: { maximo: 20, failClosed: false },
  resolver: { maximo: 8, failClosed: true },
  enlazar: { maximo: 8, failClosed: true },
  crear: { maximo: 5, failClosed: true },
  crearPorLink: { maximo: 10, failClosed: true },
};

export type MotivoRechazoRateLimit = "excedido" | "no_disponible";

export class RateLimitRechazoError extends Error {
  constructor(readonly motivo: MotivoRechazoRateLimit) {
    super(motivo === "excedido" ? "Rate limit excedido." : "Contador de rate limit no disponible.");
    this.name = "RateLimitRechazoError";
  }
}

export interface LimitadorRegistro {
  /** `sujeto` es la IP del cliente o, en `crearPorLink`, el identificador del link. */
  consumir(ruta: RutaRegistro, sujeto: string, ahora?: Date): Promise<void>;
}

export function calcularClaveRateLimit(ruta: RutaRegistro, sujeto: string, indiceVentana: number): string {
  return createHash("sha256").update(`${ruta}|${sujeto}|${indiceVentana}`).digest("hex");
}

function expiracionDeVentana(indiceVentana: number): Date {
  return new Date((indiceVentana + 2) * VENTANA_RATE_LIMIT_MS);
}

export function crearLimitadorRegistro(deps: {
  repo: RateLimitRepository;
  logger: RegistroLogger;
  politicas?: Readonly<Record<RutaRegistro, PoliticaRateLimit>>;
}): LimitadorRegistro {
  const politicas = deps.politicas ?? POLITICAS_RATE_LIMIT;

  async function contarIntento(ruta: RutaRegistro, sujeto: string, ahora: Date): Promise<number> {
    const indiceVentana = Math.floor(ahora.getTime() / VENTANA_RATE_LIMIT_MS);
    return deps.repo.incrementar({
      claveHash: calcularClaveRateLimit(ruta, sujeto, indiceVentana),
      expiraEn: expiracionDeVentana(indiceVentana),
    });
  }

  function maximoPara(ruta: RutaRegistro, sujeto: string): number {
    const maximo = politicas[ruta].maximo;
    return sujeto === IP_DESCONOCIDA ? Math.min(maximo, MAXIMO_IP_DESCONOCIDA) : maximo;
  }

  return {
    async consumir(ruta, sujeto, ahora = new Date()) {
      const politica = politicas[ruta];
      try {
        const intentos = await contarIntento(ruta, sujeto, ahora);
        if (intentos > maximoPara(ruta, sujeto)) {
          deps.logger.warn("registro.rate_limit.excedido", { ruta, intentos });
          throw new RateLimitRechazoError("excedido");
        }
      } catch (error) {
        if (error instanceof RateLimitRechazoError) {
          throw error;
        }
        deps.logger.error("registro.rate_limit.fallo_contador", {
          ruta,
          failClosed: politica.failClosed,
          detalle: error instanceof Error ? error.message : "desconocido",
        });
        if (politica.failClosed) {
          throw new RateLimitRechazoError("no_disponible");
        }
      }
    },
  };
}
