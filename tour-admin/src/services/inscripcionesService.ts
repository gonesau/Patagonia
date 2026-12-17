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
import { FirebaseError } from "firebase/app";
import { LedgerError, validarCambioMontoAcordado } from "@/domain/ledgerInscripcion";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { Vago } from "@/types/vago.types";
import { registerAuditLog } from "./auditoriaService";
import { db } from "./firebase";
import {
  inscripcionesSanitizadasService,
  SANITIZED_INSCRIPCIONES_MAX_PAGE_SIZE,
} from "./inscripcionesSanitizadasService";
import { ServiceError } from "./serviceErrors";
import type { AuditContext } from "./softDeleteService";
import { DEFAULT_PAGE_SIZE, type PaginatedResult, type PaginationParams } from "./pagination";

/**
 * Firestore rules only let roles with verFinanzas read inscripciones directly. Every other
 * role must go through the listarInscripcionesTour callable, which strips the financial fields.
 */
export interface InscripcionesReadAccess {
  canViewFinancials: boolean;
}

function isPermissionDenied(error: unknown): boolean {
  return error instanceof FirebaseError && error.code === "permission-denied";
}

function isActiveInscripcion(inscripcion: Pick<Inscripcion, "estado">): boolean {
  return inscripcion.estado !== "cancelado";
}

async function listAllSanitizedByTour(tourId: string): Promise<Inscripcion[]> {
  const page = await inscripcionesSanitizadasService.listByTour(tourId);
  if (page.hasMore) {
    throw new ServiceError("La ocurrencia tiene demasiadas inscripciones para verificarla desde tu rol.");
  }
  return page.items;
}

async function assertCanEnrollWithoutFinancialAccess(
  tourId: string,
  vagoId: string,
  cupoMaximo: number,
): Promise<void> {
  const existing = await listAllSanitizedByTour(tourId);
  if (existing.filter(isActiveInscripcion).length >= cupoMaximo) {
    throw new ServiceError("No hay cupos disponibles para esta ocurrencia.");
  }
  if (existing.some((item) => item.vagoId === vagoId)) {
    throw new ServiceError("El vago ya está inscrito en esta ocurrencia.");
  }
}

async function assertCanEnrollWithFinancialAccess(
  tourId: string,
  vagoId: string,
  cupoMaximo: number,
): Promise<void> {
  const ref = collection(db, "tours", tourId, "inscripciones");
  const activas = await inscripcionesService.countActivas(tourId);
  if (activas >= cupoMaximo) {
    throw new ServiceError("No hay cupos disponibles para esta ocurrencia.");
  }
  const duplicate = await getDocs(query(ref, where("vagoId", "==", vagoId), limit(1)));
  if (!duplicate.empty) {
    throw new ServiceError("El vago ya está inscrito en esta ocurrencia.");
  }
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
  /** Legacy tours without `inscritosActivos`; roles without verFinanzas count through the callable. */
  async countActivas(tourId: string): Promise<number> {
    const ref = collection(db, "tours", tourId, "inscripciones");
    try {
      const snapshot = await getCountFromServer(query(ref, where("estado", "!=", "cancelado")));
      return snapshot.data().count;
    } catch (error) {
      if (!isPermissionDenied(error)) {
        throw error;
      }
      return (await listAllSanitizedByTour(tourId)).filter(isActiveInscripcion).length;
    }
  },

  async listByTour(tourId: string, access: InscripcionesReadAccess): Promise<Inscripcion[]> {
    if (!access.canViewFinancials) {
      return (await inscripcionesSanitizadasService.listByTour(tourId)).items;
    }
    const ref = collection(db, "tours", tourId, "inscripciones");
    const snapshot = await getDocs(query(ref, orderBy("inscritoEn", "desc")));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Inscripcion);
  },
  async createForTour(
    tourId: string,
    vago: Vago,
    montoTotal: number,
    userId: string,
    cupoMaximo: number,
    access: InscripcionesReadAccess,
  ): Promise<string> {
    const ref = collection(db, "tours", tourId, "inscripciones");
    if (access.canViewFinancials) {
      await assertCanEnrollWithFinancialAccess(tourId, vago.id, cupoMaximo);
    } else {
      await assertCanEnrollWithoutFinancialAccess(tourId, vago.id, cupoMaximo);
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
    options: PaginationParams & InscripcionesReadAccess,
  ): Promise<PaginatedResult<Inscripcion>> {
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    if (!options.canViewFinancials) {
      const page = await inscripcionesSanitizadasService.listByTour(
        tourId,
        Math.min(pageSize, SANITIZED_INSCRIPCIONES_MAX_PAGE_SIZE),
      );
      return { items: page.items };
    }
    const ref = collection(db, "tours", tourId, "inscripciones");
    const constraints: QueryConstraint[] = [orderBy("inscritoEn", "desc"), queryLimit(pageSize)];
    if (options.cursor) {
      constraints.splice(1, 0, startAfter(options.cursor));
    }
    const snapshot = await getDocs(query(ref, ...constraints));
    const items = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Inscripcion);
    return {
      items,
      nextCursor: snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : undefined,
    };
  },
};
