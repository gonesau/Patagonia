import {
  Timestamp,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  type QueryConstraint,
  where,
} from "firebase/firestore";
import type { Pago } from "@/types/pago.types";
import type { Inscripcion } from "@/types/inscripcion.types";
import { LedgerError, redondearMonto, validarRegistroPago } from "@/domain/ledgerInscripcion";
import { omitUndefinedFields, resolveComprobanteFields } from "@/utils/comprobantes";
import { db } from "./firebase";
import { timestampToDate } from "./firestoreMappers";
import { ServiceError } from "./serviceErrors";
import { DEFAULT_PAGE_SIZE, type PaginatedResult, type PaginationParams } from "./pagination";

export const pagosService = {
  async listBetweenFechas(inicio: Date, fin: Date): Promise<Pago[]> {
    const snapshot = await getDocs(
      query(
        collection(db, "pagos"),
        where("fecha", ">=", Timestamp.fromDate(inicio)),
        where("fecha", "<=", Timestamp.fromDate(fin)),
      ),
    );
    return snapshot.docs.map(
      (item) => timestampToDate({ id: item.id, ...item.data() } as Record<string, unknown>) as unknown as Pago,
    );
  },
  async listByTour(tourId: string): Promise<Pago[]> {
    const pagosCollection = collection(db, "pagos");
    const snapshot = await getDocs(query(pagosCollection, where("tourId", "==", tourId)));
    return snapshot.docs.map((item) => timestampToDate({ id: item.id, ...item.data() } as Record<string, unknown>) as unknown as Pago);
  },
  async create(data: Omit<Pago, "id">): Promise<void> {
    const inscripcionRef = doc(db, "tours", data.tourId, "inscripciones", data.inscripcionId);
    const pagoRef = doc(collection(db, "pagos"));
    try {
      await runTransaction(db, async (transaction) => {
        const inscripcionSnapshot = await transaction.get(inscripcionRef);
        if (!inscripcionSnapshot.exists()) {
          throw new ServiceError("No se encontró la inscripción para registrar el pago.");
        }
        const inscripcion = inscripcionSnapshot.data() as Inscripcion;
        const saldos = validarRegistroPago(inscripcion, data.monto);
        const comprobantes = resolveComprobanteFields(data);
        const payload = omitUndefinedFields({
          inscripcionId: data.inscripcionId,
          tourId: data.tourId,
          vagoId: data.vagoId,
          monto: redondearMonto(data.monto),
          metodoPagoId: data.metodoPagoId,
          metodoPago: data.metodoPago,
          fecha: data.fecha ?? new Date(),
          notas: data.notas,
          registradoPor: data.registradoPor ?? "sistema",
          ...comprobantes,
          creadoEn: serverTimestamp(),
        });
        transaction.set(pagoRef, payload);
        transaction.update(inscripcionRef, {
          montoCobrado: saldos.montoCobrado,
          montoDevuelto: saldos.montoDevuelto,
          montoPagado: saldos.montoPagado,
          estadoPago: saldos.estadoPago,
        });
      });
    } catch (error) {
      if (error instanceof LedgerError) {
        throw new ServiceError(error.message);
      }
      throw error;
    }
  },
  async listPageByTour(tourId: string, options: PaginationParams = {}): Promise<PaginatedResult<Pago>> {
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    const pagosCollection = collection(db, "pagos");
    const constraints: QueryConstraint[] = [where("tourId", "==", tourId), orderBy("fecha", "desc"), limit(pageSize)];
    if (options.cursor) {
      constraints.splice(2, 0, startAfter(options.cursor));
    }
    const snapshot = await getDocs(query(pagosCollection, ...constraints));
    const items = snapshot.docs.map((item) =>
      timestampToDate({ id: item.id, ...item.data() } as Record<string, unknown>) as unknown as Pago,
    );
    return {
      items,
      nextCursor: snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : undefined,
    };
  },
};
