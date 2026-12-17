import { logger } from "firebase-functions";
import { adminDb } from "../shared/firebaseAdmin";
import type { DriveGateway } from "./driveGateway";
import { isValidDriveFolderId, readDriveFolderRecord } from "./driveFolderRecord";
import { markDriveFolderRevoked } from "./driveFolderRepository";

export const REVOCATION_BATCH_SIZE = 50;

export interface RevocationSummary {
  revoked: number;
  failed: number;
  skipped: number;
}

type ExpiredTourSnapshot = Awaited<ReturnType<ReturnType<typeof queryExpiredTours>["get"]>>["docs"][number];

function queryExpiredTours(now: Date) {
  return adminDb
    .collection("tours")
    .where("driveCarpeta.estado", "==", "lista")
    .where("driveCarpeta.revocarDesde", "<=", now)
    .orderBy("driveCarpeta.revocarDesde")
    .limit(REVOCATION_BATCH_SIZE);
}

type RevocationOutcome = "revoked" | "skipped";

async function revokeTourFolder(gateway: DriveGateway, tour: ExpiredTourSnapshot, now: Date): Promise<RevocationOutcome> {
  const folderId = readDriveFolderRecord(tour.data()?.driveCarpeta)?.id;
  if (!isValidDriveFolderId(folderId)) {
    logger.warn("revocarDriveVencido: ready folder record without a valid folder id", { tourId: tour.id });
    return "skipped";
  }
  const removedPermissions = await gateway.revokePublicAccess(folderId);
  const wasMarked = await markDriveFolderRevoked(tour.id, now);
  logger.info("revocarDriveVencido: public access revoked", {
    tourId: tour.id,
    folderId,
    removedPermissions,
    wasMarked,
  });
  return "revoked";
}

async function revokeBatch(gateway: DriveGateway, docs: ExpiredTourSnapshot[], now: Date): Promise<RevocationSummary> {
  const summary: RevocationSummary = { revoked: 0, failed: 0, skipped: 0 };
  for (const tour of docs) {
    try {
      const outcome = await revokeTourFolder(gateway, tour, now);
      summary[outcome] += 1;
    } catch (error) {
      summary.failed += 1;
      logger.error("revocarDriveVencido: tour folder could not be revoked", { tourId: tour.id, error });
    }
  }
  return summary;
}

function mergeSummaries(total: RevocationSummary, batch: RevocationSummary): RevocationSummary {
  return {
    revoked: total.revoked + batch.revoked,
    failed: total.failed + batch.failed,
    skipped: total.skipped + batch.skipped,
  };
}

/** Pagina con cursor para que los tours que fallan no se reintenten en la misma ejecucion ni bloqueen el lote. */
export async function revokeExpiredDriveFolders(gateway: DriveGateway, now: Date = new Date()): Promise<RevocationSummary> {
  let total: RevocationSummary = { revoked: 0, failed: 0, skipped: 0 };
  let cursor: ExpiredTourSnapshot | undefined;
  for (;;) {
    const baseQuery = queryExpiredTours(now);
    const page = await (cursor ? baseQuery.startAfter(cursor) : baseQuery).get();
    if (page.empty) {
      return total;
    }
    total = mergeSummaries(total, await revokeBatch(gateway, page.docs, now));
    if (page.size < REVOCATION_BATCH_SIZE) {
      return total;
    }
    cursor = page.docs[page.docs.length - 1];
  }
}
