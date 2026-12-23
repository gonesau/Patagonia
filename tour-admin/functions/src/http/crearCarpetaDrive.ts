import { logger } from "firebase-functions";
import { onCall } from "firebase-functions/v2/https";
import { createDriveGateway } from "../drive/driveGateway";
import { ensureTourDriveFolder } from "../drive/ensureTourDriveFolder";
import { assertActiveUserWithPermission } from "../shared/authorization";
import { readPayload, readRequiredTourId } from "../shared/callableInput";
import { adminDb } from "../shared/firebaseAdmin";
import { getDriveClient } from "../shared/googleClients";

const DRIVE_FOLDER_ID_PATTERN = /^[a-zA-Z0-9_-]{10,128}$/;

async function readConfiguredRootFolderId(): Promise<string | undefined> {
  const snap = await adminDb.collection("configuracion").doc("global").get();
  const raw = snap.exists ? snap.data()?.driveCarpetaRaizId : undefined;
  const candidate = typeof raw === "string" ? raw.trim() : "";
  return DRIVE_FOLDER_ID_PATTERN.test(candidate) ? candidate : undefined;
}

export const crearCarpetaDrive = onCall(async (request) => {
  const tourId = readRequiredTourId(readPayload(request.data));
  const { uid } = await assertActiveUserWithPermission(request, "tours", "update", { tourId });

  const parentFolderId = await readConfiguredRootFolderId();
  const folder = await ensureTourDriveFolder(tourId, createDriveGateway(getDriveClient(), { parentFolderId }));

  logger.info("crearCarpetaDrive ok", { uid, tourId, folderId: folder.folderId });
  return folder;
});
