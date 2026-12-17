import { httpsCallable } from "firebase/functions";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { MetodoPagoPreferido } from "@/types/opcionesPago.types";
import { getFirebaseFunctions } from "./firebase";

export const SANITIZED_INSCRIPCIONES_MAX_PAGE_SIZE = 500;

export interface SanitizedInscripcionesPage {
  items: Inscripcion[];
  hasMore: boolean;
}

const ESTADOS_INSCRIPCION: ReadonlyArray<Inscripcion["estado"]> = ["inscrito", "confirmado", "cancelado"];
const METODOS_PAGO_PREFERIDO: ReadonlyArray<MetodoPagoPreferido> = ["tarjeta", "transferencia", "efectivo"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readOptionalDate(value: unknown): Date | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function readEstado(value: unknown): Inscripcion["estado"] {
  return ESTADOS_INSCRIPCION.find((estado) => estado === value) ?? "inscrito";
}

function readMetodoPagoPreferido(value: unknown): MetodoPagoPreferido | undefined {
  return METODOS_PAGO_PREFERIDO.find((metodo) => metodo === value);
}

// The callable never sends financial amounts to roles without verFinanzas; the neutral
// values keep the Inscripcion contract the screens already rely on.
function mapInscripcion(raw: Record<string, unknown>): Inscripcion | null {
  const id = readOptionalString(raw.id);
  const vagoId = readOptionalString(raw.vagoId);
  if (!id || !vagoId) {
    return null;
  }
  return {
    id,
    vagoId,
    vagoNombre: readOptionalString(raw.vagoNombre) ?? "",
    vagoEmail: readOptionalString(raw.vagoEmail),
    vagoTelefono: readOptionalString(raw.vagoTelefono),
    estado: readEstado(raw.estado),
    montoTotal: 0,
    montoCobrado: 0,
    montoDevuelto: 0,
    montoPagado: 0,
    estadoPago: "pendiente",
    inscritoEn: readOptionalDate(raw.inscritoEn),
    origen: raw.origen === "link_registro" ? "link_registro" : undefined,
    metodoPagoPreferido: readMetodoPagoPreferido(raw.metodoPagoPreferido),
    metodoPagoPreferidoEn: readOptionalDate(raw.metodoPagoPreferidoEn),
  };
}

function readPage(data: unknown): SanitizedInscripcionesPage {
  if (!isRecord(data) || !Array.isArray(data.items)) {
    return { items: [], hasMore: false };
  }
  const items = data.items
    .filter(isRecord)
    .map(mapInscripcion)
    .filter((item): item is Inscripcion => item !== null);
  return { items, hasMore: data.hasMore === true };
}

export const inscripcionesSanitizadasService = {
  async listByTour(
    tourId: string,
    pageSize: number = SANITIZED_INSCRIPCIONES_MAX_PAGE_SIZE,
  ): Promise<SanitizedInscripcionesPage> {
    const callable = httpsCallable(getFirebaseFunctions(), "listarInscripcionesTour");
    const result = await callable({ tourId, pageSize });
    return readPage(result.data);
  },
};
