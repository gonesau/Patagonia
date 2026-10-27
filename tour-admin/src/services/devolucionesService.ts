import {
  Timestamp,
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import type { Devolucion } from "@/types/devolucion.types";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { Pago } from "@/types/pago.types";
import {
  LedgerError,
  redondearMonto,
  remanenteDevolviblePago,
  validarRegistroDevolucion,
} from "@/domain/ledgerInscripcion";
import { omitUndefinedFields, resolveComprobanteFields } from "@/utils/comprobantes";
import { registerAuditLog } from "./auditoriaService";
import { db } from "./firebase";
import { timestampToDate } from "./firestoreMappers";
import { ServiceError } from "./serviceErrors";

const DEVOLUCIONES_COLLECTION = "devoluciones";

function mapDevolucion(id: string, data: Record<string, unknown>): Devolucion {
  return timestampToDate({ id, ...data }) as unknown as Devolucion;
}

function toServiceError(error: unknown): never {
  if (error instanceof LedgerError) {
    throw new ServiceError(error.message);
  }
  throw error;
}

export interface CreateDevolucionInput extends Omit<Devolucion, "id" | "estado" | "creadoEn"> {
  usuarioEmail?: string;
}

export const devolucionesService = {
  async listBetweenFechas(inicio: Date, fin: Date): Promise<Devolucion[]> {
    const snapshot = await getDocs(
      query(
        collection(db, DEVOLUCIONES_COLLECTION),
        where("fecha", ">=", Timestamp.fromDate(inicio)),
        where("fecha", "<=", Timestamp.fromDate(fin)),
      ),
    );
    return snapshot.docs.map((item) => mapDevolucion(item.id, item.data() as Record<string, unknown>));
  },

  async listByTour(tourId: string): Promise<Devolucion[]> {
    const snapshot = await getDocs(query(collection(db, DEVOLUCIONES_COLLECTION), where("tourId", "==", tourId)));
    return snapshot.docs.map((item) => mapDevolucion(item.id, item.data() as Record<string, unknown>));
  },

  async listByInscripcion(inscripcionId: string): Promise<Devolucion[]> {
    const snapshot = await getDocs(
      query(collection(db, DEVOLUCIONES_COLLECTION), where("inscripcionId", "==", inscripcionId), limit(50)),
    );
    return snapshot.docs.map((item) => mapDevolucion(item.id, item.data() as Record<string, unknown>));
  },

  async create(data: CreateDevolucionInput): Promise<string> {
    const inscripcionRef = doc(db, "tours", data.tourId, "inscripciones", data.inscripcionId);
    const devolucionRef = doc(collection(db, DEVOLUCIONES_COLLECTION));
    const pagoOrigenRef = data.pagoOrigenId ? doc(db, "pagos", data.pagoOrigenId) : null;

    try {
      const devolucionId = await runTransaction(db, async (transaction) => {
        const inscripcionSnapshot = await transaction.get(inscripcionRef);
        if (!inscripcionSnapshot.exists()) {
          throw new ServiceError("No se encontró la inscripción para registrar la devolución.");
        }
        const inscripcion = inscripcionSnapshot.data() as Inscripcion;

        let remanentePagoOrigen: number | undefined;
        let montoDevueltoPago = 0;
        if (pagoOrigenRef) {
          const pagoSnapshot = await transaction.get(pagoOrigenRef);
          if (!pagoSnapshot.exists()) {
            throw new ServiceError("No se encontró el pago de origen de la devolución.");
          }
          const pago = pagoSnapshot.data() as Pago;
          if (pago.inscripcionId !== data.inscripcionId || pago.tourId !== data.tourId) {
            throw new ServiceError("El pago de origen no pertenece a esta inscripción.");
          }
          montoDevueltoPago = pago.montoDevuelto ?? 0;
          remanentePagoOrigen = remanenteDevolviblePago(pago.monto, montoDevueltoPago);
        }

        const saldos = validarRegistroDevolucion(inscripcion, data.monto, data.motivo, remanentePagoOrigen);
        const motivo = data.motivo.trim();
        const comprobantes = resolveComprobanteFields(data);
        const payload = omitUndefinedFields({
          inscripcionId: data.inscripcionId,
          tourId: data.tourId,
          vagoId: data.vagoId,
          pagoOrigenId: data.pagoOrigenId,
          monto: redondearMonto(data.monto),
          motivo,
          metodoPagoId: data.metodoPagoId,
          metodoPago: data.metodoPago,
          fecha: data.fecha ?? new Date(),
          ...comprobantes,
          estado: "aplicada",
          registradoPor: data.registradoPor || "sistema",
          creadoEn: serverTimestamp(),
        });

        transaction.set(devolucionRef, payload);
        transaction.update(inscripcionRef, {
          montoCobrado: saldos.montoCobrado,
          montoDevuelto: saldos.montoDevuelto,
          montoPagado: saldos.montoPagado,
          estadoPago: saldos.estadoPago,
        });
        if (pagoOrigenRef) {
          transaction.update(pagoOrigenRef, {
            montoDevuelto: redondearMonto(montoDevueltoPago + redondearMonto(data.monto)),
          });
        }
        return devolucionRef.id;
      });

      await registerAuditLog({
        usuarioId: data.registradoPor || "sistema",
        usuarioEmail: data.usuarioEmail || "sistema",
        accion: "create",
        entidad: "devolucion",
        entidadId: devolucionId,
        detalle: data.motivo.trim(),
      });
      return devolucionId;
    } catch (error) {
      toServiceError(error);
    }
  },
};
