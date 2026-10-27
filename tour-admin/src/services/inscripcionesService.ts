import {
  addDoc,
  collection,
  doc,
  getCountFromServer,
  getDocs,
  limit as queryLimit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  limit,
  type QueryConstraint,
} from "firebase/firestore";
import { LedgerError, validarCambioMontoAcordado } from "@/domain/ledgerInscripcion";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { Vago } from "@/types/vago.types";
import type { UserRole } from "@/types/usuario.types";
import { stripInscripcionFinancials } from "@/auth/financialPrivacy";
import { registerAuditLog } from "./auditoriaService";
import { db } from "./firebase";
import { ServiceError } from "./serviceErrors";
import type { AuditContext } from "./softDeleteService";
import { DEFAULT_PAGE_SIZE, type PaginatedResult, type PaginationParams } from "./pagination";

function applyViewerPrivacy(inscripciones: Inscripcion[], viewerRole?: UserRole): Inscripcion[] {
  if (!viewerRole || viewerRole === "admin") {
    return inscripciones;
  }
  return inscripciones.map((item) => stripInscripcionFinancials(item, viewerRole));
}

async function registerMontoAcordadoAudit(
  inscripcionId: string,
  montoAnterior: number,
  montoNuevo: number,
  context: AuditContext,
): Promise<void> {
  try {
    await registerAuditLog({
      usuarioId: context.usuarioId,
      usuarioEmail: context.usuarioEmail,
      accion: "update",
      entidad: "inscripciones",
      entidadId: inscripcionId,
      detalle: `Monto acordado: $${montoAnterior.toFixed(2)} -> $${montoNuevo.toFixed(2)}`,
    });
  } catch (error) {
    console.error("[inscripcionesService.updateMontoAcordado] No se pudo registrar la auditoría", error);
  }
}

export const inscripcionesService = {
  async countActivas(tourId: string): Promise<number> {
    const ref = collection(db, "tours", tourId, "inscripciones");
    const snapshot = await getCountFromServer(query(ref, where("estado", "!=", "cancelado")));
    return snapshot.data().count;
  },

  async listByTour(tourId: string, viewerRole?: UserRole): Promise<Inscripcion[]> {
    const ref = collection(db, "tours", tourId, "inscripciones");
    const snapshot = await getDocs(query(ref, orderBy("inscritoEn", "desc")));
    const items = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Inscripcion);
    return applyViewerPrivacy(items, viewerRole);
  },
  async createForTour(
    tourId: string,
    vago: Vago,
    montoTotal: number,
    userId: string,
    cupoMaximo: number,
  ): Promise<string> {
    const ref = collection(db, "tours", tourId, "inscripciones");
    const activas = await this.countActivas(tourId);
    if (activas >= cupoMaximo) {
      throw new ServiceError("No hay cupos disponibles para esta ocurrencia.");
    }
    const duplicate = await getDocs(query(ref, where("vagoId", "==", vago.id), limit(1)));
    if (!duplicate.empty) {
      throw new ServiceError("El vago ya está inscrito en esta ocurrencia.");
    }
    const created = await addDoc(ref, {
      vagoId: vago.id,
      vagoNombre: `${vago.nombre} ${vago.apellido}`,
      vagoEmail: vago.email,
      vagoTelefono: vago.telefono,
      estado: "inscrito",
      montoTotal,
      montoPagado: 0,
      estadoPago: "pendiente",
      inscritoEn: serverTimestamp(),
      inscritoPor: userId,
    });
    return created.id;
  },
  async updatePaymentState(
    tourId: string,
    inscripcionId: string,
    montoPagado: number,
    estadoPago: Inscripcion["estadoPago"],
  ): Promise<void> {
    await updateDoc(doc(db, "tours", tourId, "inscripciones", inscripcionId), { montoPagado, estadoPago });
  },
  async updateMontoAcordado(tourId: string, inscripcionId: string, nuevoMonto: number, context: AuditContext): Promise<void> {
    const inscripcionRef = doc(db, "tours", tourId, "inscripciones", inscripcionId);
    let montoAnterior = 0;
    try {
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(inscripcionRef);
        if (!snapshot.exists()) {
          throw new ServiceError("No se encontró la inscripción.");
        }
        const inscripcion = snapshot.data() as Inscripcion;
        montoAnterior = inscripcion.montoTotal ?? 0;
        const cambio = validarCambioMontoAcordado(inscripcion, nuevoMonto);
        transaction.update(inscripcionRef, {
          montoTotal: cambio.montoTotal,
          montoCobrado: cambio.montoCobrado,
          montoDevuelto: cambio.montoDevuelto,
          montoPagado: cambio.montoPagado,
          estadoPago: cambio.estadoPago,
        });
      });
    } catch (error) {
      if (error instanceof LedgerError) {
        throw new ServiceError(error.message);
      }
      throw error;
    }
    await registerMontoAcordadoAudit(inscripcionId, montoAnterior, nuevoMonto, context);
  },
  async cancelInscripcion(tourId: string, inscripcionId: string): Promise<void> {
    await updateDoc(doc(db, "tours", tourId, "inscripciones", inscripcionId), { estado: "cancelado" });
  },
  async listPageByTour(
    tourId: string,
    options: PaginationParams & { viewerRole?: UserRole } = {},
  ): Promise<PaginatedResult<Inscripcion>> {
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    const ref = collection(db, "tours", tourId, "inscripciones");
    const constraints: QueryConstraint[] = [orderBy("inscritoEn", "desc"), queryLimit(pageSize)];
    if (options.cursor) {
      constraints.splice(1, 0, startAfter(options.cursor));
    }
    const snapshot = await getDocs(query(ref, ...constraints));
    const items = applyViewerPrivacy(
      snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Inscripcion),
      options.viewerRole,
    );
    return {
      items,
      nextCursor: snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : undefined,
    };
  },
};
