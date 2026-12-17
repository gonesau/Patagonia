import { HttpsError } from "firebase-functions/v2/https";
import { readDriveFolderRecord } from "./driveFolderRecord";

/** Devuelve la URL de la carpeta solo si el acceso publico sigue vigente. */
export function resolveShareableFolderUrl(tour: Record<string, unknown>): string {
  const record = readDriveFolderRecord(tour.driveCarpeta);
  if (record?.estado === "revocada") {
    throw new HttpsError("failed-precondition", "El enlace de fotos de Drive ya no está disponible.");
  }
  const url = record?.estado === "lista" ? record.url : tour.driveFolderUrl;
  if (typeof url !== "string" || url.length === 0) {
    throw new HttpsError("failed-precondition", "La ocurrencia no tiene carpeta de Drive registrada.");
  }
  return url;
}
