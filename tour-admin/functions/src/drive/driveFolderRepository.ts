import { randomUUID } from "node:crypto";
import { HttpsError } from "firebase-functions/v2/https";
import { adminDb } from "../shared/firebaseAdmin";
import {
  readDriveFolderRecord,
  serializeDriveFolderRecord,
  type DriveFolderRecord,
} from "./driveFolderRecord";

export const RESERVATION_TIMEOUT_MS = 5 * 60 * 1000;

export type FolderReservation =
  | { kind: "existing"; folderId: string; url: string }
  | { kind: "reserved"; reservationId: string; tourName: string; tourEnd: unknown };

export interface ReadyFolder {
  id: string;
  url: string;
  revocarDesde: Date;
}

function tourReference(tourId: string) {
  return adminDb.collection("tours").doc(tourId);
}

function readLegacyFolder(tour: Record<string, unknown>): { folderId: string; url: string } | undefined {
  const { driveFolderId, driveFolderUrl } = tour;
  if (typeof driveFolderId === "string" && typeof driveFolderUrl === "string" && driveFolderId && driveFolderUrl) {
    return { folderId: driveFolderId, url: driveFolderUrl };
  }
  return undefined;
}

function isReservationActive(record: DriveFolderRecord, now: Date): boolean {
  return now.getTime() - record.creadoEn.getTime() < RESERVATION_TIMEOUT_MS;
}

function resolveExistingFolder(record: DriveFolderRecord | undefined, tour: Record<string, unknown>, now: Date) {
  if (!record) {
    const legacy = readLegacyFolder(tour);
    return legacy ? ({ kind: "existing", ...legacy } as const) : undefined;
  }
  if (record.estado === "revocada") {
    throw new HttpsError("failed-precondition", "El acceso público a la carpeta de Drive ya fue revocado.");
  }
  if (record.estado === "lista" && record.id && record.url) {
    return { kind: "existing", folderId: record.id, url: record.url } as const;
  }
  if (record.estado === "creando" && isReservationActive(record, now)) {
    throw new HttpsError("failed-precondition", "La carpeta de Drive se está creando. Intenta de nuevo en unos instantes.");
  }
  return undefined;
}

export async function reserveDriveFolder(tourId: string, now: Date): Promise<FolderReservation> {
  const reservationId = randomUUID();
  const tourRef = tourReference(tourId);
  return adminDb.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(tourRef);
    const tour = snapshot.data();
    if (!snapshot.exists || !tour) {
      throw new HttpsError("not-found", "No se encontró la ocurrencia.");
    }
    const existing = resolveExistingFolder(readDriveFolderRecord(tour.driveCarpeta), tour, now);
    if (existing) {
      return existing;
    }
    const reservation: DriveFolderRecord = { estado: "creando", creadoEn: now, reservaId: reservationId };
    transaction.update(tourRef, { driveCarpeta: serializeDriveFolderRecord(reservation) });
    return {
      kind: "reserved",
      reservationId,
      tourName: typeof tour.nombre === "string" ? tour.nombre : "Tour",
      tourEnd: tour.fechaFin ?? tour.fechaInicio,
    } as const;
  });
}

export async function completeDriveFolderReservation(
  tourId: string,
  reservationId: string,
  folder: ReadyFolder,
): Promise<void> {
  const tourRef = tourReference(tourId);
  await adminDb.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(tourRef);
    const record = readDriveFolderRecord(snapshot.data()?.driveCarpeta);
    if (record?.estado !== "creando" || record.reservaId !== reservationId) {
      throw new Error("Drive folder reservation was lost before completion");
    }
    const readyRecord: DriveFolderRecord = {
      estado: "lista",
      creadoEn: record.creadoEn,
      id: folder.id,
      url: folder.url,
      revocarDesde: folder.revocarDesde,
    };
    transaction.update(tourRef, {
      driveFolderId: folder.id,
      driveFolderUrl: folder.url,
      driveCarpeta: serializeDriveFolderRecord(readyRecord),
    });
  });
}

/** Se usa null porque FieldValue.delete() no es portable al doble de pruebas; los lectores tratan null como ausente. */
export async function releaseDriveFolderReservation(tourId: string, reservationId: string): Promise<void> {
  const tourRef = tourReference(tourId);
  await adminDb.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(tourRef);
    const record = readDriveFolderRecord(snapshot.data()?.driveCarpeta);
    if (record?.estado === "creando" && record.reservaId === reservationId) {
      transaction.update(tourRef, { driveCarpeta: null });
    }
  });
}

export async function markDriveFolderRevoked(tourId: string, now: Date): Promise<boolean> {
  const tourRef = tourReference(tourId);
  return adminDb.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(tourRef);
    const record = readDriveFolderRecord(snapshot.data()?.driveCarpeta);
    if (record?.estado !== "lista") {
      return false;
    }
    const revokedRecord: DriveFolderRecord = { ...record, estado: "revocada", revocadaEn: now };
    transaction.update(tourRef, { driveCarpeta: serializeDriveFolderRecord(revokedRecord) });
    return true;
  });
}
