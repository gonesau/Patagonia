import { HttpsError } from "firebase-functions/v2/https";

const MAX_INSCRIPCION_IDS = 30;
const MAX_ID_LENGTH = 128;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readPayload(data: unknown): Record<string, unknown> {
  if (!isPlainObject(data)) {
    throw new HttpsError("invalid-argument", "Solicitud inválida.");
  }
  return data;
}

function isSafeDocumentId(value: string): boolean {
  return value.length > 0 && value.length <= MAX_ID_LENGTH && !value.includes("/");
}

export function readRequiredTourId(payload: Record<string, unknown>): string {
  const value = typeof payload.tourId === "string" ? payload.tourId.trim() : "";
  if (!isSafeDocumentId(value)) {
    throw new HttpsError("invalid-argument", "tourId es obligatorio.");
  }
  return value;
}

export function readOptionalInscripcionIds(payload: Record<string, unknown>): string[] {
  const value = payload.inscripcionIds;
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value) || value.length > MAX_INSCRIPCION_IDS) {
    throw new HttpsError("invalid-argument", "inscripcionIds es inválido.");
  }
  const ids = value.map((item) => (typeof item === "string" ? item.trim() : ""));
  if (!ids.every(isSafeDocumentId)) {
    throw new HttpsError("invalid-argument", "inscripcionIds es inválido.");
  }
  return ids;
}

export function readOptionalText(payload: Record<string, unknown>, key: string, maxLength: number): string {
  const value = payload[key];
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string" || value.length > maxLength) {
    throw new HttpsError("invalid-argument", `${key} es inválido.`);
  }
  return value.trim();
}
