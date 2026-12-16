"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.completarRegistroLinkCallable = exports.resolverIdentidadRegistroCallable = exports.consultarLinkRegistroCallable = exports.revocarLinkRegistro = exports.listarLinksRegistro = exports.crearLinkRegistroCallable = void 0;
const firebase_functions_1 = require("firebase-functions");
const https_1 = require("firebase-functions/v2/https");
const firestoreRegistroRepositorio_js_1 = require("../registro/firestoreRegistroRepositorio.js");
const registroLinkCore_js_1 = require("../registro/registroLinkCore.js");
const registroLinkHttp_js_1 = require("./registroLinkHttp.js");
const publico = { invoker: "public" };
exports.crearLinkRegistroCallable = (0, https_1.onCall)(async (request) => {
    const uid = await (0, registroLinkHttp_js_1.exigirAdmin)(request);
    const tourId = typeof request.data?.tourId === "string" ? request.data.tourId : "";
    if (!tourId) {
        throw new https_1.HttpsError("invalid-argument", "tourId es obligatorio.");
    }
    try {
        const creado = await (0, registroLinkCore_js_1.crearLinkRegistro)({
            repo: firestoreRegistroRepositorio_js_1.firestoreRegistroRepositorio,
            tourId,
            creadoPor: uid,
            ahora: new Date(),
        });
        firebase_functions_1.logger.info("Link de registro creado", { tourId, uid });
        return {
            token: creado.token,
            expiraEnIso: creado.expiraEn.toISOString(),
            advertenciaCupo: creado.advertenciaCupo,
        };
    }
    catch (error) {
        throw (0, registroLinkHttp_js_1.aHttpsError)(error);
    }
});
exports.listarLinksRegistro = (0, https_1.onCall)(async (request) => {
    await (0, registroLinkHttp_js_1.exigirAdmin)(request);
    const tourId = typeof request.data?.tourId === "string" ? request.data.tourId : "";
    if (!tourId) {
        throw new https_1.HttpsError("invalid-argument", "tourId es obligatorio.");
    }
    const ahora = new Date();
    const links = await firestoreRegistroRepositorio_js_1.firestoreRegistroRepositorio.listarLinks(tourId);
    return { links: links.map((item) => (0, registroLinkCore_js_1.resumenLink)(item, ahora)) };
});
exports.revocarLinkRegistro = (0, https_1.onCall)(async (request) => {
    await (0, registroLinkHttp_js_1.exigirAdmin)(request);
    const token = typeof request.data?.token === "string" ? request.data.token : "";
    if (!token) {
        throw new https_1.HttpsError("invalid-argument", "token es obligatorio.");
    }
    const link = await firestoreRegistroRepositorio_js_1.firestoreRegistroRepositorio.obtenerLink(token);
    if (!link || link.estado !== "pendiente") {
        throw new https_1.HttpsError("failed-precondition", "Solo se puede revocar un link pendiente.");
    }
    await firestoreRegistroRepositorio_js_1.firestoreRegistroRepositorio.revocarLink(token);
    return { ok: true };
});
exports.consultarLinkRegistroCallable = (0, https_1.onCall)(publico, async (request) => {
    const token = typeof request.data?.token === "string" ? request.data.token : "";
    if (!token) {
        throw new https_1.HttpsError("invalid-argument", "token es obligatorio.");
    }
    (0, registroLinkHttp_js_1.consumirRateLimit)(`consultar:${(0, registroLinkHttp_js_1.ipDe)(request)}:${token}`);
    try {
        return await (0, registroLinkCore_js_1.consultarLinkRegistro)({
            repo: firestoreRegistroRepositorio_js_1.firestoreRegistroRepositorio,
            token,
            ahora: new Date(),
        });
    }
    catch (error) {
        throw (0, registroLinkHttp_js_1.aHttpsError)(error);
    }
});
exports.resolverIdentidadRegistroCallable = (0, https_1.onCall)(publico, async (request) => {
    const token = typeof request.data?.token === "string" ? request.data.token : "";
    const identificador = typeof request.data?.identificador === "string" ? request.data.identificador : "";
    const identificadorSecundario = typeof request.data?.identificadorSecundario === "string" ? request.data.identificadorSecundario : undefined;
    if (!token || !identificador) {
        throw new https_1.HttpsError("invalid-argument", "token e identificador son obligatorios.");
    }
    (0, registroLinkHttp_js_1.consumirRateLimit)(`resolver:${(0, registroLinkHttp_js_1.ipDe)(request)}`);
    try {
        return await (0, registroLinkCore_js_1.resolverIdentidadRegistro)({
            repo: firestoreRegistroRepositorio_js_1.firestoreRegistroRepositorio,
            token,
            identificador,
            identificadorSecundario,
            ahora: new Date(),
        });
    }
    catch (error) {
        throw (0, registroLinkHttp_js_1.aHttpsError)(error);
    }
});
exports.completarRegistroLinkCallable = (0, https_1.onCall)(publico, async (request) => {
    const token = typeof request.data?.token === "string" ? request.data.token : "";
    const identificador = typeof request.data?.identificador === "string" ? request.data.identificador : "";
    const identificadorSecundario = typeof request.data?.identificadorSecundario === "string" ? request.data.identificadorSecundario : undefined;
    const decision = request.data?.decision === "enlazar" ? "enlazar" : "crear";
    if (!token || !identificador) {
        throw new https_1.HttpsError("invalid-argument", "token e identificador son obligatorios.");
    }
    (0, registroLinkHttp_js_1.consumirRateLimit)(`completar:${(0, registroLinkHttp_js_1.ipDe)(request)}`);
    try {
        const resultado = await (0, registroLinkCore_js_1.completarRegistroLink)({
            repo: firestoreRegistroRepositorio_js_1.firestoreRegistroRepositorio,
            token,
            identificador,
            identificadorSecundario,
            decision: decision,
            datos: leerDatos(request.data?.datos),
            ahora: new Date(),
        });
        if (!resultado.ok) {
            throw new https_1.HttpsError(resultado.codigo === "IDENTIFICADOR_INVALIDO" || resultado.codigo === "DATOS_INVALIDOS"
                ? "invalid-argument"
                : "failed-precondition", resultado.mensaje, { codigo: resultado.codigo, previewNombre: resultado.previewNombre });
        }
        return { ok: true };
    }
    catch (error) {
        throw (0, registroLinkHttp_js_1.aHttpsError)(error);
    }
});
function leerDatos(value) {
    const data = value && typeof value === "object" ? value : {};
    const texto = (campo) => (typeof data[campo] === "string" ? data[campo] : "");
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
//# sourceMappingURL=registroLinkCallables.js.map