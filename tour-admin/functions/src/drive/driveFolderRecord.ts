export type DriveFolderStatus = "creando" | "lista" | "revocada";

export interface DriveFolderRecord {
  estado: DriveFolderStatus;
  creadoEn: Date;
  reservaId?: string;
  id?: string;
  url?: string;
  revocarDesde?: Date;
  revocadaEn?: Date;
}

const DRIVE_FOLDER_STATUSES: readonly string[] = ["creando", "lista", "revocada"];
const DRIVE_FOLDER_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

/** The folder id is interpolated into Drive API requests, so only the plain id alphabet is accepted. */
export function isValidDriveFolderId(value: unknown): value is string {
  return typeof value === "string" && DRIVE_FOLDER_ID_PATTERN.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasToDate(value: unknown): value is { toDate: () => Date } {
  return isRecord(value) && typeof value.toDate === "function";
}

export function toDate(value: unknown): Date | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }
  return hasToDate(value) ? toDate(value.toDate()) : undefined;
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function isDriveFolderStatus(value: unknown): value is DriveFolderStatus {
  return typeof value === "string" && DRIVE_FOLDER_STATUSES.includes(value);
}

export function readDriveFolderRecord(value: unknown): DriveFolderRecord | undefined {
  if (!isRecord(value) || !isDriveFolderStatus(value.estado)) {
    return undefined;
  }
  return {
    estado: value.estado,
    creadoEn: toDate(value.creadoEn) ?? new Date(0),
    reservaId: readOptionalString(value.reservaId),
    id: readOptionalString(value.id),
    url: readOptionalString(value.url),
    revocarDesde: toDate(value.revocarDesde),
    revocadaEn: toDate(value.revocadaEn),
  };
}

export function serializeDriveFolderRecord(record: DriveFolderRecord): Record<string, unknown> {
  const entries = Object.entries(record).filter(([, fieldValue]) => fieldValue !== undefined);
  return Object.fromEntries(entries);
}
