import { logger } from "firebase-functions";
import { HttpsError } from "firebase-functions/v2/https";
import type { DriveGateway } from "./driveGateway";
import { toDate } from "./driveFolderRecord";
import {
  completeDriveFolderReservation,
  releaseDriveFolderReservation,
  reserveDriveFolder,
} from "./driveFolderRepository";
import { computeRevokeFrom, readPublicRetentionDays } from "./drivePublicRetention";

export interface TourDriveFolder {
  url: string;
  folderId: string;
}

interface RollbackContext {
  gateway: DriveGateway;
  tourId: string;
  reservationId: string;
  createdFolderId: string | undefined;
}

function buildFolderName(tourName: string, now: Date): string {
  return `${tourName} - ${now.toLocaleDateString("es-SV")}`;
}

async function discardOrphanFolder(gateway: DriveGateway, tourId: string, folderId: string | undefined): Promise<void> {
  if (!folderId) {
    return;
  }
  try {
    await gateway.deleteFolder(folderId);
  } catch (error) {
    logger.error("ensureTourDriveFolder: orphan Drive folder could not be deleted", { tourId, folderId, error });
  }
}

async function releaseReservationSafely(tourId: string, reservationId: string): Promise<void> {
  try {
    await releaseDriveFolderReservation(tourId, reservationId);
  } catch (error) {
    logger.error("ensureTourDriveFolder: reservation could not be released", { tourId, reservationId, error });
  }
}

async function rollback(context: RollbackContext): Promise<void> {
  await discardOrphanFolder(context.gateway, context.tourId, context.createdFolderId);
  await releaseReservationSafely(context.tourId, context.reservationId);
}

async function createPublicFolder(gateway: DriveGateway, folderName: string, onCreated: (folderId: string) => void) {
  const folder = await gateway.createFolder(folderName);
  onCreated(folder.id);
  await gateway.grantPublicReadAccess(folder.id);
  return folder;
}

export async function ensureTourDriveFolder(
  tourId: string,
  gateway: DriveGateway,
  now: Date = new Date(),
): Promise<TourDriveFolder> {
  const reservation = await reserveDriveFolder(tourId, now);
  if (reservation.kind === "existing") {
    return { url: reservation.url, folderId: reservation.folderId };
  }
  const context: RollbackContext = {
    gateway,
    tourId,
    reservationId: reservation.reservationId,
    createdFolderId: undefined,
  };
  try {
    const folder = await createPublicFolder(gateway, buildFolderName(reservation.tourName, now), (folderId) => {
      context.createdFolderId = folderId;
    });
    const tourEnd = toDate(reservation.tourEnd) ?? now;
    const revocarDesde = computeRevokeFrom(tourEnd, readPublicRetentionDays());
    await completeDriveFolderReservation(tourId, reservation.reservationId, { ...folder, revocarDesde });
    return { url: folder.url, folderId: folder.id };
  } catch (error) {
    logger.error("ensureTourDriveFolder failed, rolling back", { tourId, error });
    await rollback(context);
    throw new HttpsError("internal", "No fue posible crear la carpeta en Drive.");
  }
}
