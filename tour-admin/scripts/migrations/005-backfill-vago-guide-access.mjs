import { initAdmin, safeUpdate } from "./migration-utils.mjs";

function collectTourGuideIds(tourData) {
  const guideIds = new Set(Array.isArray(tourData.guiaIds) ? tourData.guiaIds.filter((id) => typeof id === "string" && id) : []);
  if (typeof tourData.guiaId === "string" && tourData.guiaId) {
    guideIds.add(tourData.guiaId);
  }
  return guideIds;
}

async function collectGuideIdsByVago(db) {
  const guideIdsByVago = new Map();
  const tours = await db.collection("tours").get();
  for (const tour of tours.docs) {
    const guideIds = collectTourGuideIds(tour.data());
    const inscripciones = await tour.ref.collection("inscripciones").get();
    for (const inscripcion of inscripciones.docs) {
      const { vagoId, estado } = inscripcion.data();
      if (typeof vagoId !== "string" || !vagoId || estado === "cancelado") {
        continue;
      }
      const accumulated = guideIdsByVago.get(vagoId) ?? new Set();
      guideIds.forEach((guideId) => accumulated.add(guideId));
      guideIdsByVago.set(vagoId, accumulated);
    }
  }
  return guideIdsByVago;
}

/**
 * Fills vagos.guiaIdsConAcceso for data created before the trigger existed. Firestore rules only
 * let guides read vagos that carry their guiaId in that field.
 */
export async function backfillVagoGuideAccess(dryRun = true) {
  const db = initAdmin();
  const guideIdsByVago = await collectGuideIdsByVago(db);
  let patched = 0;
  for (const [vagoId, guideIds] of guideIdsByVago) {
    const vagoRef = db.collection("vagos").doc(vagoId);
    const vagoSnapshot = await vagoRef.get();
    if (!vagoSnapshot.exists) {
      continue;
    }
    await safeUpdate(vagoRef, { guiaIdsConAcceso: [...guideIds].sort() }, dryRun);
    patched += 1;
  }
  return { patched };
}
