import { isIP } from "node:net";
import { HttpsError } from "firebase-functions/v2/https";
import type { CallableRequest } from "firebase-functions/v2/https";
import { RegistroNegocioError } from "../registro/registroLinkCore.js";
import type { CodigoRegistro } from "../domain/registroIdentidad.js";
import {
  MENSAJE_PERFIL_EXISTENTE,
  MENSAJE_TOUR_NO_DISPONIBLE,
  MENSAJE_VINCULACION_FALLIDA,
} from "../domain/registroIdentidad.js";
import { firestoreRateLimitRepository } from "../registro/rateLimitRepository.js";
import { registroLogger } from "../registro/registroLogger.js";
import {
  crearLimitadorRegistro,
  IP_DESCONOCIDA,
  RateLimitRechazoError,
  type LimitadorRegistro,
  type RutaRegistro,
} from "../registro/registroRateLimiter.js";

export function aHttpsError(error: unknown): HttpsError {
  if (error instanceof HttpsError) {
    return error;
  }
  if (error instanceof RegistroNegocioError) {
    return new HttpsError(codigoHttp(error.codigo), error.message, { codigo: error.codigo });
  }
  if (error instanceof Error && esCodigo(error.message)) {
    return new HttpsError(codigoHttp(error.message), mensajeDeCodigo(error.message), { codigo: error.message });
  }
  return new HttpsError("internal", "No fue posible completar el registro. Intenta nuevamente.");
}

function esCodigo(value: string): value is CodigoRegistro {
  return (
    value === "TOKEN_USADO" ||
    value === "TOKEN_REVOCADO" ||
    value === "TOKEN_EXPIRADO" ||
    value === "TOKEN_INVALIDO" ||
    value === "SIN_CUPO" ||
    value === "YA_INSCRITO" ||
    value === "IDENTIFICADOR_INVALIDO" ||
    value === "REQUIERE_CONFIRMACION" ||
    value === "AMBIGUO" ||
    value === "DATOS_INVALIDOS" ||
    value === "VINCULACION_FALLIDA" ||
    value === "TOUR_NO_DISPONIBLE"
  );
}

function codigoHttp(codigo: CodigoRegistro): "failed-precondition" | "not-found" | "invalid-argument" | "resource-exhausted" {
  if (codigo === "TOKEN_INVALIDO") {
    return "not-found";
  }
  if (codigo === "IDENTIFICADOR_INVALIDO" || codigo === "DATOS_INVALIDOS") {
    return "invalid-argument";
  }
  return "failed-precondition";
}

function mensajeDeCodigo(codigo: CodigoRegistro): string {
  if (codigo === "TOKEN_USADO") {
    return "Este enlace ya fue usado.";
  }
  if (codigo === "SIN_CUPO") {
    return "No hay cupos disponibles para este tour.";
  }
  if (codigo === "YA_INSCRITO") {
    return "Ya estás inscrito en este tour.";
  }
  if (codigo === "REQUIERE_CONFIRMACION") {
    return MENSAJE_PERFIL_EXISTENTE;
  }
  if (codigo === "VINCULACION_FALLIDA") {
    return MENSAJE_VINCULACION_FALLIDA;
  }
  if (codigo === "TOUR_NO_DISPONIBLE") {
    return MENSAJE_TOUR_NO_DISPONIBLE;
  }
  return "No fue posible completar el registro.";
}

const limitadorPorDefecto = crearLimitadorRegistro({ repo: firestoreRateLimitRepository, logger: registroLogger });

export async function exigirRateLimit(
  request: CallableRequest,
  ruta: RutaRegistro,
  limitador: LimitadorRegistro = limitadorPorDefecto,
): Promise<void> {
  try {
    await limitador.consumir(ruta, ipDe(request));
  } catch (error) {
    throw aHttpsErrorDeRateLimit(error);
  }
}

function aHttpsErrorDeRateLimit(error: unknown): HttpsError {
  if (error instanceof RateLimitRechazoError && error.motivo === "no_disponible") {
    return new HttpsError("unavailable", "El servicio no está disponible por el momento. Intentá nuevamente.");
  }
  return new HttpsError("resource-exhausted", "Demasiados intentos. Esperá unos minutos.");
}

export async function exigirRateLimitPorLink(
  token: string,
  limitador: LimitadorRegistro = limitadorPorDefecto,
): Promise<void> {
  try {
    await limitador.consumir("crearPorLink", token);
  } catch (error) {
    throw aHttpsErrorDeRateLimit(error);
  }
}

function valorDeCabecera(valor: string | string[] | undefined): string {
  return Array.isArray(valor) ? valor.join(",") : (valor ?? "");
}

// Cloud Run agrega la IP real al FINAL de X-Forwarded-For; las entradas de la izquierda y req.ip las controla el cliente.
export function ipDe(request: CallableRequest): string {
  const cabecera = valorDeCabecera(request.rawRequest?.headers?.["x-forwarded-for"]);
  const entradas = cabecera.split(",").map((entrada) => entrada.trim());
  const ipDelBalanceador = entradas.reverse().find((entrada) => isIP(entrada) !== 0);
  if (ipDelBalanceador) {
    return ipDelBalanceador;
  }
  const direccionDelSocket = request.rawRequest?.socket?.remoteAddress;
  return direccionDelSocket && isIP(direccionDelSocket) !== 0 ? direccionDelSocket : IP_DESCONOCIDA;
}