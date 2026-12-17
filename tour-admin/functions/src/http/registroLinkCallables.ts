import { logger } from "firebase-functions";
import { HttpsError, onCall } from "firebase-functions/v2/https";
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
import { aHttpsError, consumirRateLimit, exigirAdmin, ipDe } from "./registroLinkHttp.js";

const publico = { invoker: "public" as const };

export const crearLinkRegistroCallable = onCall(async (request) => {
  const uid = await exigirAdmin(request);
  const tourId = typeof request.data?.tourId === "string" ? request.data.tourId : "";
  if (!tourId) {
    throw new HttpsError("invalid-argument", "tourId es obligatorio.");
  }
  try {
    const creado = await crearLinkRegistro({
      repo: firestoreRegistroRepositorio,
      tourId,
      creadoPor: uid,
      ahora: new Date(),
    });
    logger.info("Link de registro creado", { tourId, uid });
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
  await exigirAdmin(request);
  const tourId = typeof request.data?.tourId === "string" ? request.data.tourId : "";
  if (!tourId) {
    throw new HttpsError("invalid-argument", "tourId es obligatorio.");
  }
  const ahora = new Date();
  const links = await firestoreRegistroRepositorio.listarLinks(tourId);
  return { links: links.map((item) => resumenLink(item, ahora)) };
});

export const revocarLinkRegistro = onCall(async (request) => {
  await exigirAdmin(request);
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  if (!token) {
    throw new HttpsError("invalid-argument", "token es obligatorio.");
  }
  const link = await firestoreRegistroRepositorio.obtenerLink(token);
  if (!link || link.estado !== "pendiente") {
    throw new HttpsError("failed-precondition", "Solo se puede revocar un link pendiente.");
  }
  await firestoreRegistroRepositorio.revocarLink(token);
  return { ok: true };
});

export const consultarLinkRegistroCallable = onCall(publico, async (request) => {
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  if (!token) {
    throw new HttpsError("invalid-argument", "token es obligatorio.");
  }
  consumirRateLimit(`consultar:${ipDe(request)}:${token}`);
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
  consumirRateLimit(`resolver:${ipDe(request)}`);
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
  const decision = request.data?.decision === "enlazar" ? "enlazar" : "crear";
  if (!token || !identificador) {
    throw new HttpsError("invalid-argument", "token e identificador son obligatorios.");
  }
  consumirRateLimit(`completar:${ipDe(request)}`);
  try {
    const resultado = await completarRegistroLink({
      repo: firestoreRegistroRepositorio,
      token,
      identificador,
      identificadorSecundario,
      decision: decision as DecisionRegistro,
      datos: leerDatos(request.data?.datos),
      ahora: new Date(),
    });
    if (!resultado.ok) {
      throw new HttpsError(
        resultado.codigo === "IDENTIFICADOR_INVALIDO" || resultado.codigo === "DATOS_INVALIDOS"
          ? "invalid-argument"
          : "failed-precondition",
        resultado.mensaje,
        { codigo: resultado.codigo, previewNombre: resultado.previewNombre },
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
  consumirRateLimit(`preferencia:${ipDe(request)}`);
  try {
    await registrarPreferenciaPago({ repo: firestoreRegistroRepositorio, token, metodo: request.data?.metodo });
    logger.info("Preferencia de pago registrada", { metodo: request.data?.metodo });
    return { ok: true };
  } catch (error) {
    throw aHttpsError(error);
  }
});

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
