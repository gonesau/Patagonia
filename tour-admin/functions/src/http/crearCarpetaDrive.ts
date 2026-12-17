import { logger } from "firebase-functions";
import { onCall } from "firebase-functions/v2/https";
import { createDriveGateway } from "../drive/driveGateway";
import { ensureTourDriveFolder } from "../drive/ensureTourDriveFolder";
import { assertActiveUserWithPermission } from "../shared/authorization";
import { readPayload, readRequiredTourId } from "../shared/callableInput";
import { getDriveClient } from "../shared/googleClients";

export const crearCarpetaDrive = onCall(async (request) => {
  const tourId = readRequiredTourId(readPayload(request.data));
  const { uid } = await assertActiveUserWithPermission(request, "tours", "update", { tourId });

  const folder = await ensureTourDriveFolder(tourId, createDriveGateway(getDriveClient()));

  logger.info("crearCarpetaDrive ok", { uid, tourId, folderId: folder.folderId });
  return folder;
});
