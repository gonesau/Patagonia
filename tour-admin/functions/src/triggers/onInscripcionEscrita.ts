import { FieldValue } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { adminDb } from "../shared/firebaseAdmin";

function isInscripcionActiva(data: FirebaseFirestore.DocumentData | undefined): boolean {
  if (!data) {
    return false;
  }
  return data.estado !== "cancelado";
}

/**
 * Mantiene `tours/{tourId}.inscritosActivos` desnormalizado para evitar N+1
 * en calendario, dashboard y listados.
 */
export const onInscripcionEscrita = onDocumentWritten(
  "tours/{tourId}/inscripciones/{inscripcionId}",
  async (event) => {
    const tourId = event.params.tourId;
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const wasActive = isInscripcionActiva(before);
    const isActive = isInscripcionActiva(after);

    if (wasActive === isActive && event.data?.before.exists && event.data.after.exists) {
      return;
    }

    const tourRef = adminDb.collection("tours").doc(tourId);
    const inscritosSnap = await tourRef.collection("inscripciones").get();
    const inscritosActivos = inscritosSnap.docs.filter((docSnap) => isInscripcionActiva(docSnap.data())).length;

    await tourRef.set(
      {
        inscritosActivos,
        actualizadoEn: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    logger.info("inscritosActivos actualizado", { tourId, inscritosActivos });
  },
);
