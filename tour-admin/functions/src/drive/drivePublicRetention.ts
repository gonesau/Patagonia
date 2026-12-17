import { logger } from "firebase-functions";

export const DEFAULT_PUBLIC_RETENTION_DAYS = 30;
const MAX_PUBLIC_RETENTION_DAYS = 3650;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export function readPublicRetentionDays(rawValue: string | undefined = process.env.DRIVE_PUBLIC_RETENTION_DAYS): number {
  if (rawValue === undefined || rawValue.trim() === "") {
    return DEFAULT_PUBLIC_RETENTION_DAYS;
  }
  const parsed = Number(rawValue);
  const isValid = Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_PUBLIC_RETENTION_DAYS;
  if (!isValid) {
    logger.warn("DRIVE_PUBLIC_RETENTION_DAYS is invalid, using the default", { rawValue });
    return DEFAULT_PUBLIC_RETENTION_DAYS;
  }
  return parsed;
}

export function computeRevokeFrom(tourEnd: Date, retentionDays: number): Date {
  return new Date(tourEnd.getTime() + retentionDays * MILLISECONDS_PER_DAY);
}
