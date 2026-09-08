"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exigirAdmin = exigirAdmin;
exports.aHttpsError = aHttpsError;
exports.consumirRateLimit = consumirRateLimit;
exports.ipDe = ipDe;
const https_1 = require("firebase-functions/v2/https");
const registroLinkCore_js_1 = require("../registro/registroLinkCore.js");
const registroIdentidad_js_1 = require("../domain/registroIdentidad.js");
const intentos = new Map();
function exigirAdmin(request) {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Debes iniciar sesión para ejecutar esta acción.");
    }
    if (request.auth.token.rol !== "admin") {
        throw new https_1.HttpsError("permission-denied", "No tienes permisos para esta acción.");
    }
    return request.auth.uid;
}
function aHttpsError(error) {
    if (error instanceof https_1.HttpsError) {
        return error;
    }
    if (error instanceof registroLinkCore_js_1.RegistroNegocioError) {
        return new https_1.HttpsError(codigoHttp(error.codigo), error.message, { codigo: error.codigo });
    }
    if (error instanceof Error && esCodigo(error.message)) {
        return new https_1.HttpsError(codigoHttp(error.message), mensajeDeCodigo(error.message), { codigo: error.message });
    }
    return new https_1.HttpsError("internal", "No fue posible completar el registro. Intenta nuevamente.");
}
function esCodigo(value) {
    return (value === "TOKEN_USADO" ||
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
        value === "TOUR_NO_DISPONIBLE");
}
function codigoHttp(codigo) {
    if (codigo === "TOKEN_INVALIDO") {
        return "not-found";
    }
    if (codigo === "IDENTIFICADOR_INVALIDO" || codigo === "DATOS_INVALIDOS") {
        return "invalid-argument";
    }
    return "failed-precondition";
}
function mensajeDeCodigo(codigo) {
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
function consumirRateLimit(clave, ahora = Date.now()) {
    const ventana = intentos.get(clave);
    if (!ventana || ventana.resetAt <= ahora) {
        intentos.set(clave, { count: 1, resetAt: ahora + 10 * 60 * 1000 });
        return;
    }
    if (!(0, registroIdentidad_js_1.permitirIntento)(ventana.count)) {
        throw new https_1.HttpsError("resource-exhausted", "Demasiados intentos. Esperá unos minutos.");
    }
    ventana.count += 1;
}
function ipDe(request) {
    const forwarded = request.rawRequest?.headers?.["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
        return forwarded.split(",")[0]?.trim() ?? "desconocida";
    }
    return request.rawRequest?.ip ?? "desconocida";
}
//# sourceMappingURL=registroLinkHttp.js.map