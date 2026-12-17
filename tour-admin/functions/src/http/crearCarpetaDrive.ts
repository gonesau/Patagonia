import { logger } from "firebase-functions";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { assertActiveUserWithPermission } from "../shared/authorization";
import { readPayload, readRequiredTourId } from "../shared/callableInput";
import { getDriveClient } from "../shared/googleClients";
import { adminDb } from "../shared/firebaseAdmin";

export const crearCarpetaDrive = onCall(async (request) => {
  const tourId = readRequiredTourId(readPayload(request.data));
  const { uid } = await assertActiveUserWithPermission(request, "tours", "update", { tourId });

  const tourRef = adminDb.collection("tours").doc(tourId);
  const tourSnapshot = await tourRef.get();
  if (!tourSnapshot.exists) {
    throw new HttpsError("not-found", "No se encontró la ocurrencia.");
  }
  const tour = tourSnapshot.data();
  if (tour?.driveFolderUrl && tour?.driveFolderId) {
    return { url: tour.driveFolderUrl, folderId: tour.driveFolderId };
  }
  const drive = getDriveClient();
  const folderName = `${tour?.nombre ?? "Tour"} - ${new Date().toLocaleDateString("es-SV")}`;
  const createdFolder = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
    },
    fields: "id, webViewLink",
  });
  const folderId = createdFolder.data.id;
  if (!folderId) {
    logger.error("crearCarpetaDrive: Drive returned no folder id", { uid, tourId });
    throw new HttpsError("internal", "No fue posible crear la carpeta en Drive.");
  }
  await drive.permissions.create({
    fileId: folderId,
    requestBody: { role: "reader", type: "anyone" },
  });
  const folderUrl = createdFolder.data.webViewLink ?? `https://drive.google.com/drive/folders/${folderId}`;
  await tourRef.update({ driveFolderId: folderId, driveFolderUrl: folderUrl });

  logger.info("crearCarpetaDrive ok", { uid, tourId, folderId });
  return { url: folderUrl, folderId };
});
