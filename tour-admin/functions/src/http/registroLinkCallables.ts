import { logger } from "firebase-functions";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { firestoreRegistroRepositorio } from "../registro/firestoreRegistroRepositorio.js";
import {
  completarRegistroLink,
  consultarLinkRegistro,
  crearLinkRegistro,
  registrarPreferenciaPago,
  resolverIdentidadRegistro,
  resumenLink,
} from "../registro/registroLinkCore.js";
import type { DatosAltaPublica, DecisionRegistro } from "../domain/registroIdentidad.js";
import { aHttpsError, exigirRateLimit, exigirRateLimitPorLink } from "./registroLinkHttp.js";
import { assertActiveUserWithPermission } from "../shared/authorization.js";
import { readRequiredTourId, readPayload } from "../shared/callableInput.js";

const publico = { invoker: "public" as const };

export const crearLinkRegistroCallable = onCall(async (request) => {
  const payload = readPayload(request.data);
  const tourId = readRequiredTourId(payload);
  const caller = await assertActiveUserWithPermission(request, "tours", "update", { tourId });
  
  try {
    const creado = await crearLinkRegistro({
      repo: firestoreRegistroRepositorio,
      tourId,
      creadoPor: caller.uid,
      ahora: new Date(),
    });
    logger.info("Link de registro creado", { tourId, uid: caller.uid });
    return {
      token: creado.token,
      expiraEnIso: creado.expiraEn.toISOString(),
      advertenciaCupo: creado.advertenciaCupo,
    };
  } catch (error) {
    throw aHttpsError(error);
  }
});

export const listarLinksRegistro = onCall(async (request) => {
  const payload = readPayload(request.data);
  const tourId = readRequiredTourId(payload);
  const caller = await assertActiveUserWithPermission(request, "tours", "update", { tourId });
  
  const ahora = new Date();
  const links = await firestoreRegistroRepositorio.listarLinks(tourId);
  logger.info("Links listados", { tourId, uid: caller.uid });
  return { links: links.map((item) => resumenLink(item, ahora)) };
});

export const revocarLinkRegistro = onCall(async (request) => {
  const payload = readPayload(request.data);
  const token = typeof payload.token === "string" ? payload.token.trim() : "";
  if (!token) {
    throw new HttpsError("invalid-argument", "token es obligatorio.");
  }
  
  const link = await firestoreRegistroRepositorio.obtenerLink(token);
  if (!link) {
    throw new HttpsError("not-found", "Link no encontrado.");
  }
  
  const tourId = link.tourId;
  const caller = await assertActiveUserWithPermission(request, "tours", "update", { tourId });
  
  if (link.estado !== "pendiente") {
    throw new HttpsError("failed-precondition", "Solo se puede revocar un link pendiente.");
  }
  await firestoreRegistroRepositorio.revocarLink(token);
  logger.info("Link revocado", { tourId, uid: caller.uid, token });
  return { ok: true };
});

export const consultarLinkRegistroCallable = onCall(publico, async (request) => {
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  if (!token) {
    throw new HttpsError("invalid-argument", "token es obligatorio.");
  }
  await exigirRateLimit(request, "consultar");
  try {
    return await consultarLinkRegistro({
      repo: firestoreRegistroRepositorio,
      token,
      ahora: new Date(),
    });
  } catch (error) {
    throw aHttpsError(error);
  }
});

export const resolverIdentidadRegistroCallable = onCall(publico, async (request) => {
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  const identificador = typeof request.data?.identificador === "string" ? request.data.identificador : "";
  const identificadorSecundario =
    typeof request.data?.identificadorSecundario === "string" ? request.data.identificadorSecundario : undefined;
  if (!token || !identificador) {
    throw new HttpsError("invalid-argument", "token e identificador son obligatorios.");
  }
  await exigirRateLimit(request, "resolver");
  try {
    return await resolverIdentidadRegistro({
      repo: firestoreRegistroRepositorio,
      token,
      identificador,
      identificadorSecundario,
      ahora: new Date(),
    });
  } catch (error) {
    throw aHttpsError(error);
  }
});

export const completarRegistroLinkCallable = onCall(publico, async (request) => {
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  const identificador = typeof request.data?.identificador === "string" ? request.data.identificador : "";
  const identificadorSecundario =
    typeof request.data?.identificadorSecundario === "string" ? request.data.identificadorSecundario : undefined;
  const decision: DecisionRegistro = request.data?.decision === "enlazar" ? "enlazar" : "crear";
  if (!token || !identificador) {
    throw new HttpsError("invalid-argument", "token e identificador son obligatorios.");
  }
  await exigirRateLimitDeCompletar(request, decision, token);
  try {
    const resultado = await completarRegistroLink({
      repo: firestoreRegistroRepositorio,
      token,
      identificador,
      identificadorSecundario,
      decision,
      datos: leerDatos(request.data?.datos),
      ahora: new Date(),
    });
    if (!resultado.ok) {
      throw new HttpsError(
        resultado.codigo === "IDENTIFICADOR_INVALIDO" || resultado.codigo === "DATOS_INVALIDOS"
          ? "invalid-argument"
          : "failed-precondition",
        resultado.mensaje,
        { codigo: resultado.codigo },
      );
    }
    return { ok: true, opcionesPago: resultado.opcionesPago };
  } catch (error) {
    throw aHttpsError(error);
  }
});

export const registrarPreferenciaPagoCallable = onCall(publico, async (request) => {
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  if (!token) {
    throw new HttpsError("invalid-argument", "token es obligatorio.");
  }
  await exigirRateLimit(request, "preferencia");
  try {
    await registrarPreferenciaPago({
      repo: firestoreRegistroRepositorio,
      token,
      metodo: request.data?.metodo,
      ahora: new Date(),
    });
    logger.info("Preferencia de pago registrada", { metodo: request.data?.metodo });
    return { ok: true };
  } catch (error) {
    throw aHttpsError(error);
  }
});

async function exigirRateLimitDeCompletar(
  request: CallableRequest,
  decision: DecisionRegistro,
  token: string,
): Promise<void> {
  await exigirRateLimit(request, "completar");
  if (decision === "enlazar") {
    await exigirRateLimit(request, "enlazar");
    return;
  }
  await exigirRateLimit(request, "crear");
  await exigirRateLimitPorLink(token);
}

function leerDatos(value: unknown): DatosAltaPublica {
  const data = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const texto = (campo: string) => (typeof data[campo] === "string" ? data[campo] : "");
  return {
    nombre: texto("nombre"),
    apellido: texto("apellido"),
    email: texto("email"),
    telefono: texto("telefono"),
    telefonoWhatsapp: texto("telefonoWhatsapp"),
    dui: texto("dui"),
    genero: texto("genero"),
    fechaNacimiento: texto("fechaNacimiento"),
    contactoEmergenciaNombre: texto("contactoEmergenciaNombre"),
    contactoEmergenciaRelacion: texto("contactoEmergenciaRelacion"),
    contactoEmergenciaTel: texto("contactoEmergenciaTel"),
    restriccionesMedicas: texto("restriccionesMedicas"),
  };
}
