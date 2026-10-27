"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emailDeInscripcion = emailDeInscripcion;
exports.emailsDeInscripciones = emailsDeInscripciones;
function emailDeInscripcion(data) {
    const email = typeof data?.vagoEmail === "string" ? data.vagoEmail.trim() : "";
    return email.length > 0 ? email : null;
}
function emailsDeInscripciones(inscripciones) {
    return inscripciones.map(emailDeInscripcion).filter((email) => email !== null);
}
//# sourceMappingURL=emailRecipients.js.map