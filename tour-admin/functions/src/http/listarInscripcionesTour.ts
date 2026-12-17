import { logger } from "firebase-functions";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { assertActiveUserWithPermission } from "../shared/authorization";
import { readPayload, readRequiredTourId } from "../shared/callableInput";
import { adminDb } from "../shared/firebaseAdmin";

const DEFAULT_PAGE_SIZE = 200;
const MAX_PAGE_SIZE = 500;

/** Mirrors inscripcionFinancialFields() in firestore.rules; a test keeps both lists in sync. */
export const INSCRIPCION_FINANCIAL_FIELDS = [
  "montoTotal",
  "montoPagado",
  "montoCobrado",
  "montoDevuelto",
  "estadoPago",
] as const;

/**
 * Allow-list for roles without verFinanzas: any field not named here (including fields added to
 * the document in the future) is never returned to them.
 */
export const INSCRIPCION_PUBLIC_FIELDS = [
  "vagoId",
  "vagoNombre",
  "vagoEmail",
  "vagoTelefono",
  "estado",
  "inscritoEn",
  "origen",
  "metodoPagoPreferido",
  "metodoPagoPreferidoEn",
] as const;

type InscripcionView = Record<string, unknown>;

export interface ListarInscripcionesTourResult {
  items: InscripcionView[];
  hasMore: boolean;
}

function isTimestampLike(value: unknown): value is { toDate: () => Date } {
  return typeof value === "object" && value !== null && typeof (value as { toDate?: unknown }).toDate === "function";
}

function toJsonSafe(value: unknown): unknown {
  if (isTimestampLike(value)) {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(toJsonSafe);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toJsonSafe(item)]));
  }
  return value;
}

export function projectPublicFields(data: Record<string, unknown>): Record<string, unknown> {
  const projected: Record<string, unknown> = {};
  for (const field of INSCRIPCION_PUBLIC_FIELDS) {
    if (field in data) {
      projected[field] = data[field];
    }
  }
  return projected;
}

function readPageSize(payload: Record<string, unknown>): number {
  const value = payload.pageSize;
  if (value === undefined || value === null) {
    return DEFAULT_PAGE_SIZE;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_PAGE_SIZE) {
    throw new HttpsError("invalid-argument", "pageSize es inválido.");
  }
  return value;
}

export async function listarInscripcionesTourHandler(
  request: CallableRequest,
): Promise<ListarInscripcionesTourResult> {
  const payload = readPayload(request.data);
  const tourId = readRequiredTourId(payload);
  const pageSize = readPageSize(payload);
  const caller = await assertActiveUserWithPermission(request, "tours", "view", { tourId });

  const snapshot = await adminDb
    .collection("tours")
    .doc(tourId)
    .collection("inscripciones")
    .orderBy("inscritoEn", "desc")
    .limit(pageSize + 1)
    .get();

  const canViewFinancials = caller.role.verFinanzas;
  const items = snapshot.docs.slice(0, pageSize).map((document) => {
    const data = (document.data() ?? {}) as Record<string, unknown>;
    const visibleData = canViewFinancials ? data : projectPublicFields(data);
    return { id: document.id, ...(toJsonSafe(visibleData) as Record<string, unknown>) };
  });

  logger.info("Inscripciones listadas", { tourId, uid: caller.uid, count: items.length, canViewFinancials });
  return { items, hasMore: snapshot.docs.length > pageSize };
}

export const listarInscripcionesTour = onCall(listarInscripcionesTourHandler);
