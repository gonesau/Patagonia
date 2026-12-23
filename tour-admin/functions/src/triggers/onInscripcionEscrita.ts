import { FieldValue } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { adminDb } from "../shared/firebaseAdmin";
import { readVagoId, syncVagosGuideAccess } from "./vagoGuideAccess";

type InscripcionData = FirebaseFirestore.DocumentData | undefined;

function isInscripcionActiva(data: InscripcionData): boolean {
  if (!data) {
    return false;
  }
  return data.estado !== "cancelado";
}

async function refreshInscritosActivos(tourId: string): Promise<void> {
  const tourRef = adminDb.collection("tours").doc(tourId);
  const inscritosActivos = await adminDb.runTransaction(async (tx) => {
    const tourSnap = await tx.get(tourRef);
    if (!tourSnap.exists) {
      return null;
    }
    const inscritosSnap = await tx.get(tourRef.collection("inscripciones"));
    const count = inscritosSnap.docs.filter((docSnap) => isInscripcionActiva(docSnap.data())).length;
    tx.update(tourRef, {
      inscritosActivos: count,
      actualizadoEn: FieldValue.serverTimestamp(),
    });
    return count;
  });

  if (inscritosActivos !== null) {
    logger.info("inscritosActivos actualizado", { tourId, inscritosActivos });
  }
}

function collectVagoIdsToSync(before: InscripcionData, after: InscripcionData): string[] {
  const hasActivityChanged = isInscripcionActiva(before) !== isInscripcionActiva(after);
  const beforeVagoId = readVagoId(before);
  const afterVagoId = readVagoId(after);
  if (!hasActivityChanged && beforeVagoId === afterVagoId) {
    return [];
  }
  return [beforeVagoId, afterVagoId].filter((vagoId): vagoId is string => vagoId !== null);
}

export async function handleInscripcionWrite(
  tourId: string,
  before: InscripcionData,
  after: InscripcionData,
): Promise<void> {
  const hasActivityChanged = isInscripcionActiva(before) !== isInscripcionActiva(after);
  const isCreationOrDeletion = before === undefined || after === undefined;
  if (hasActivityChanged || isCreationOrDeletion) {
    await refreshInscritosActivos(tourId);
  }
  await syncVagosGuideAccess(collectVagoIdsToSync(before, after));
}

/**
 * Mantiene `tours/{tourId}.inscritosActivos` desnormalizado para evitar N+1
 * en calendario, dashboard y listados, y `vagos.guiaIdsConAcceso` para que las
 * reglas permitan a cada guia leer solo los vagos de sus tours.
 */
export const onInscripcionEscrita = onDocumentWritten(
  "tours/{tourId}/inscripciones/{inscripcionId}",
  async (event) => {
    await handleInscripcionWrite(event.params.tourId, event.data?.before.data(), event.data?.after.data());
  },
);
