"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onInscripcionEscrita = void 0;
const firestore_1 = require("firebase-admin/firestore");
const firebase_functions_1 = require("firebase-functions");
const firestore_2 = require("firebase-functions/v2/firestore");
const firebaseAdmin_1 = require("../shared/firebaseAdmin");
function isInscripcionActiva(data) {
    if (!data) {
        return false;
    }
    return data.estado !== "cancelado";
}
/**
 * Mantiene `tours/{tourId}.inscritosActivos` desnormalizado para evitar N+1
 * en calendario, dashboard y listados.
 */
exports.onInscripcionEscrita = (0, firestore_2.onDocumentWritten)("tours/{tourId}/inscripciones/{inscripcionId}", async (event) => {
    const tourId = event.params.tourId;
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const wasActive = isInscripcionActiva(before);
    const isActive = isInscripcionActiva(after);
    if (wasActive === isActive && event.data?.before.exists && event.data.after.exists) {
        return;
    }
    const tourRef = firebaseAdmin_1.adminDb.collection("tours").doc(tourId);
    const inscritosSnap = await tourRef.collection("inscripciones").get();
    const inscritosActivos = inscritosSnap.docs.filter((docSnap) => isInscripcionActiva(docSnap.data())).length;
    await tourRef.set({
        inscritosActivos,
        actualizadoEn: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    firebase_functions_1.logger.info("inscritosActivos actualizado", { tourId, inscritosActivos });
});
//# sourceMappingURL=onInscripcionEscrita.js.map