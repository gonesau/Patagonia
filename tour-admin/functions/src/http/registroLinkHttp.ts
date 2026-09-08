import { HttpsError } from "firebase-functions/v2/https";
import type { CallableRequest } from "firebase-functions/v2/https";
import { RegistroNegocioError } from "../registro/registroLinkCore.js";
import type { CodigoRegistro } from "../domain/registroIdentidad.js";
import { permitirIntento } from "../domain/registroIdentidad.js";

const intentos = new Map<string, { count: number; resetAt: number }>();

export function exigirAdmin(request: CallableRequest): string {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para ejecutar esta acción.");
  }
  if (request.auth.token.rol !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos para esta acción.");
  }
  return request.auth.uid;
}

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
    value === "DUI_EN_USO" ||
    value === "EMAIL_EN_USO" ||
    value === "DATOS_INVALIDOS" ||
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
  if (codigo === "DUI_EN_USO") {
    return "Ese DUI ya está registrado. Confirmá si sos esa persona.";
  }
  if (codigo === "EMAIL_EN_USO") {
    return "Ese correo ya está registrado. Confirmá si sos esa persona.";
  }
  return "No fue posible completar el registro.";
}

export function consumirRateLimit(clave: string, ahora = Date.now()): void {
  const ventana = intentos.get(clave);
  if (!ventana || ventana.resetAt <= ahora) {
    intentos.set(clave, { count: 1, resetAt: ahora + 10 * 60 * 1000 });
    return;
  }
  if (!permitirIntento(ventana.count)) {
    throw new HttpsError("resource-exhausted", "Demasiados intentos. Esperá unos minutos.");
  }
  ventana.count += 1;
}

export function ipDe(request: CallableRequest): string {
  const forwarded = request.rawRequest?.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0]?.trim() ?? "desconocida";
  }
  return request.rawRequest?.ip ?? "desconocida";
}
