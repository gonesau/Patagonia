import { logger } from "firebase-functions";
import { adminDb } from "../shared/firebaseAdmin";

type DocumentRecord = Record<string, unknown>;

function isActiveInscripcion(data: DocumentRecord | undefined): boolean {
  return data !== undefined && data.estado !== "cancelado";
}

function readStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

export function collectTourGuideIds(tourData: DocumentRecord | undefined): string[] {
  if (!tourData) {
    return [];
  }
  const guideIds = new Set(readStringList(tourData.guiaIds));
  if (typeof tourData.guiaId === "string" && tourData.guiaId.length > 0) {
    guideIds.add(tourData.guiaId);
  }
  return [...guideIds].sort();
}

export function haveSameGuideIds(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((guideId, index) => guideId === right[index]);
}

function tourIdFromInscripcionPath(inscripcionPath: string): string | null {
  const segments = inscripcionPath.split("/");
  const isInscripcionPath = segments.length === 4 && segments[0] === "tours" && segments[2] === "inscripciones";
  return isInscripcionPath ? segments[1] : null;
}

async function loadGuideIdsOfTours(
  tx: FirebaseFirestore.Transaction,
  tourIds: string[],
): Promise<string[]> {
  const tourSnapshots = await Promise.all(
    tourIds.map((tourId) => tx.get(adminDb.collection("tours").doc(tourId))),
  );
  const guideIds = new Set<string>();
  for (const tourSnapshot of tourSnapshots) {
    collectTourGuideIds(tourSnapshot.data() as DocumentRecord | undefined).forEach((guideId) => guideIds.add(guideId));
  }
  return [...guideIds].sort();
}

async function loadActiveTourIdsOfVago(
  tx: FirebaseFirestore.Transaction,
  vagoId: string,
): Promise<string[]> {
  const snapshot = await tx.get(adminDb.collectionGroup("inscripciones").where("vagoId", "==", vagoId));
  const tourIds = new Set<string>();
  for (const inscripcion of snapshot.docs) {
    const tourId = tourIdFromInscripcionPath(inscripcion.ref.path);
    if (tourId && isActiveInscripcion(inscripcion.data() as DocumentRecord | undefined)) {
      tourIds.add(tourId);
    }
  }
  return [...tourIds];
}

/**
 * Recalculates vagos.guiaIdsConAcceso from the source of truth (active inscripciones and
 * the guides of their tours) inside a transaction so concurrent triggers converge.
 */
export async function syncVagoGuideAccess(vagoId: string): Promise<void> {
  const vagoRef = adminDb.collection("vagos").doc(vagoId);
  const updatedCount = await adminDb.runTransaction(async (tx) => {
    const vagoSnapshot = await tx.get(vagoRef);
    if (!vagoSnapshot.exists) {
      return null;
    }
    const activeTourIds = await loadActiveTourIdsOfVago(tx, vagoId);
    const expectedGuideIds = await loadGuideIdsOfTours(tx, activeTourIds);
    const currentGuideIds = readStringList((vagoSnapshot.data() as DocumentRecord | undefined)?.guiaIdsConAcceso).sort();
    if (haveSameGuideIds(currentGuideIds, expectedGuideIds)) {
      return null;
    }
    tx.update(vagoRef, { guiaIdsConAcceso: expectedGuideIds });
    return expectedGuideIds.length;
  });
  if (updatedCount !== null) {
    logger.info("guiaIdsConAcceso actualizado", { vagoId, guideCount: updatedCount });
  }
}

export async function syncVagosGuideAccess(vagoIds: string[]): Promise<void> {
  const uniqueVagoIds = [...new Set(vagoIds)];
  await Promise.all(uniqueVagoIds.map((vagoId) => syncVagoGuideAccess(vagoId)));
}

export async function listActiveVagoIdsOfTour(tourId: string): Promise<string[]> {
  const snapshot = await adminDb.collection("tours").doc(tourId).collection("inscripciones").get();
  const vagoIds = new Set<string>();
  for (const inscripcion of snapshot.docs) {
    const data = inscripcion.data() as DocumentRecord | undefined;
    if (isActiveInscripcion(data) && typeof data?.vagoId === "string" && data.vagoId.length > 0) {
      vagoIds.add(data.vagoId);
    }
  }
  return [...vagoIds];
}

export function readVagoId(inscripcionData: DocumentRecord | undefined): string | null {
  const vagoId = inscripcionData?.vagoId;
  return typeof vagoId === "string" && vagoId.length > 0 ? vagoId : null;
}
