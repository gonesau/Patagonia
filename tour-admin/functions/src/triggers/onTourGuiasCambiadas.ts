import { onDocumentWritten } from "firebase-functions/v2/firestore";
import {
  collectTourGuideIds,
  haveSameGuideIds,
  listActiveVagoIdsOfTour,
  syncVagosGuideAccess,
} from "./vagoGuideAccess";

type TourData = FirebaseFirestore.DocumentData | undefined;

export async function handleTourGuidesChange(tourId: string, before: TourData, after: TourData): Promise<void> {
  if (before === undefined) {
    return;
  }
  if (haveSameGuideIds(collectTourGuideIds(before), collectTourGuideIds(after))) {
    return;
  }
  await syncVagosGuideAccess(await listActiveVagoIdsOfTour(tourId));
}

/**
 * Reassigning or deleting a tour changes which guides may read its vagos, so the
 * denormalized `vagos.guiaIdsConAcceso` of every enrolled vago is recomputed.
 */
export const onTourGuiasCambiadas = onDocumentWritten("tours/{tourId}", async (event) => {
  await handleTourGuidesChange(event.params.tourId, event.data?.before.data(), event.data?.after.data());
});
