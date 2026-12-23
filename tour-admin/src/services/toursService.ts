import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  type QueryConstraint,
} from "firebase/firestore";
import type { TourOcurrencia } from "@/types/tour.types";
import type { UserRole } from "@/types/usuario.types";
import type { Role } from "@/domain/roles";
import { stripTourFinancials } from "@/auth/financialPrivacy";
import { db } from "./firebase";
import { timestampToDate } from "./firestoreMappers";
import { DEFAULT_PAGE_SIZE, type PaginatedResult, type PaginationParams } from "./pagination";

import type { EstadoTourId } from "@/types/estadoTour.types";

const toursCollection = collection(db, "tours");

/** Drive folder fields are written by Cloud Functions only; the rules reject client writes. */
type ServerManagedTourFields = "driveFolderId" | "driveFolderUrl";
type TourCreateData = Omit<TourOcurrencia, "id" | "creadoEn" | "actualizadoEn" | "estado" | ServerManagedTourFields>;
type TourUpdateData = Partial<Omit<TourOcurrencia, "estado" | ServerManagedTourFields>>;

/**
 * Calcula el estado operativo de un tour en tiempo de lectura.
 * Prioridad: cancelado manual → en_curso → realizado → programado.
 */
function calcularEstadoTour(tour: TourOcurrencia): EstadoTourId {
  if (tour.cancelado === true) {
    return "cancelado";
  }
  const now = new Date();
  const inicio = new Date(tour.fechaInicio);
  const fin = new Date(tour.fechaFin);
  if (inicio <= now && now <= fin) {
    return "en_curso";
  }
  if (fin < now) {
    return "realizado";
  }
  return "programado";
}

function normalizeTour(data: Record<string, unknown>, id: string): TourOcurrencia {
  const mappedData = timestampToDate(data) as unknown as TourOcurrencia;
  const normalizedGuideIds =
    Array.isArray(mappedData.guiaIds) && mappedData.guiaIds.length > 0
      ? mappedData.guiaIds.filter((value): value is string => typeof value === "string" && value.length > 0)
      : mappedData.guiaId
        ? [mappedData.guiaId]
        : [];

  const normalized: TourOcurrencia = {
    ...mappedData,
    id,
    guiaIds: normalizedGuideIds,
    guiaId: normalizedGuideIds[0] || mappedData.guiaId || "",
  };

  // Estado calculado dinámicamente; sobrescribe cualquier valor guardado en Firestore.
  normalized.estado = calcularEstadoTour(normalized);

  return normalized;
}

function isVisibleTour(item: TourOcurrencia): boolean {
  return (item.activo ?? true) === true && !item.eliminadoDefinitivamente;
}

type ViewerRoleInput = UserRole | Role | null;

function applyViewerPrivacy(tours: TourOcurrencia[], viewerRole?: ViewerRoleInput): TourOcurrencia[] {
  if (viewerRole === undefined) {
    return tours;
  }
  return tours.map((tour) => stripTourFinancials(tour, viewerRole));
}

export const toursService = {
  async getById(tourId: string, viewerRole?: ViewerRoleInput): Promise<TourOcurrencia | null> {
    const snapshot = await getDoc(doc(db, "tours", tourId));
    if (!snapshot.exists()) {
      return null;
    }
    const tour = normalizeTour(snapshot.data() as Record<string, unknown>, snapshot.id);
    if (viewerRole === undefined) {
      return tour;
    }
    return stripTourFinancials(tour, viewerRole);
  },

  async listByPlantilla(
    plantillaId: string,
    options: { includeInactive?: boolean } = {},
  ): Promise<TourOcurrencia[]> {
    const snapshot = await getDocs(query(toursCollection, where("plantillaId", "==", plantillaId)));
    const all = snapshot.docs.map((item) => normalizeTour(item.data() as Record<string, unknown>, item.id));
    const filtered = options.includeInactive ? all : all.filter(isVisibleTour);
    return filtered.sort((a, b) => new Date(b.fechaInicio).getTime() - new Date(a.fechaInicio).getTime());
  },

  async listOnLocalDate(day: Date): Promise<TourOcurrencia[]> {
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0);
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
    const snapshot = await getDocs(
      query(
        toursCollection,
        where("fechaInicio", ">=", Timestamp.fromDate(start)),
        where("fechaInicio", "<=", Timestamp.fromDate(end)),
      ),
    );
    return snapshot.docs
      .map((item) => normalizeTour(item.data() as Record<string, unknown>, item.id))
      .filter(isVisibleTour);
  },

  /** Tours cuyo inicio cae dentro de [start, end). Pensado para vistas acotadas como el calendario. */
  async listBetween(
    start: Date,
    end: Date,
    options: { guiaId?: string; viewerRole?: ViewerRoleInput } = {},
  ): Promise<TourOcurrencia[]> {
    if (options.guiaId !== undefined) {
      const page = await this.listPage({ guiaId: options.guiaId, pageSize: 300, viewerRole: options.viewerRole });
      return page.items.filter((tour) => {
        const inicio = new Date(tour.fechaInicio);
        return inicio >= start && inicio < end;
      });
    }
    const snapshot = await getDocs(
      query(
        toursCollection,
        where("fechaInicio", ">=", Timestamp.fromDate(start)),
        where("fechaInicio", "<", Timestamp.fromDate(end)),
        orderBy("fechaInicio", "asc"),
      ),
    );
    return applyViewerPrivacy(
      snapshot.docs
        .map((item) => normalizeTour(item.data() as Record<string, unknown>, item.id))
        .filter(isVisibleTour),
      options.viewerRole,
    );
  },

  async list(guiaId?: string, viewerRole?: ViewerRoleInput): Promise<TourOcurrencia[]> {
    if (guiaId !== undefined) {
      const page = await this.listPage({ guiaId, pageSize: 500, viewerRole });
      return page.items;
    }
    const snapshot = await getDocs(query(toursCollection, orderBy("fechaInicio", "desc")));
    return applyViewerPrivacy(
      snapshot.docs
        .map((item) => normalizeTour(item.data() as Record<string, unknown>, item.id))
        .filter(isVisibleTour),
      viewerRole,
    );
  },
  async create(data: TourCreateData): Promise<void> {
    const guiaIds = data.guiaIds?.filter((value) => value.length > 0) ?? (data.guiaId ? [data.guiaId] : []);
    await addDoc(toursCollection, {
      ...data,
      guiaIds,
      guiaId: guiaIds[0] || data.guiaId || "",
      creadoEn: serverTimestamp(),
      actualizadoEn: serverTimestamp(),
    });
  },
  async update(tourId: string, data: TourUpdateData): Promise<void> {
    const guiaIds =
      data.guiaIds !== undefined
        ? data.guiaIds.filter((value) => value.length > 0)
        : data.guiaId
          ? [data.guiaId]
          : undefined;
    const payload =
      guiaIds !== undefined
        ? { ...data, guiaIds, guiaId: guiaIds[0] || data.guiaId || "" }
        : data;
    await updateDoc(doc(db, "tours", tourId), { ...payload, actualizadoEn: serverTimestamp() });
  },
  async listPage(
    options: PaginationParams & { guiaId?: string; viewerRole?: ViewerRoleInput } = {},
  ): Promise<PaginatedResult<TourOcurrencia>> {
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    const { viewerRole } = options;
    if (options.guiaId !== undefined) {
      if (!options.guiaId.trim()) {
        return { items: [] };
      }
      const [byPrimary, byList] = await Promise.all([
        getDocs(query(toursCollection, where("guiaId", "==", options.guiaId), orderBy("fechaInicio", "desc"), limit(300))),
        getDocs(query(toursCollection, where("guiaIds", "array-contains", options.guiaId), orderBy("fechaInicio", "desc"), limit(300))),
      ]);
      const merged = new Map<string, TourOcurrencia>();
      for (const docSnap of byPrimary.docs) {
        merged.set(docSnap.id, normalizeTour(docSnap.data() as Record<string, unknown>, docSnap.id));
      }
      for (const docSnap of byList.docs) {
        merged.set(docSnap.id, normalizeTour(docSnap.data() as Record<string, unknown>, docSnap.id));
      }
      const sorted = applyViewerPrivacy(
        Array.from(merged.values()).filter(isVisibleTour).sort(
          (a, b) => new Date(b.fechaInicio).getTime() - new Date(a.fechaInicio).getTime(),
        ),
        viewerRole,
      );
      return {
        items: sorted.slice(0, pageSize),
        nextCursor: undefined,
      };
    }
    const constraints: QueryConstraint[] = [orderBy("fechaInicio", "desc")];
    if (options.cursor) {
      constraints.push(startAfter(options.cursor));
    }
    constraints.push(limit(pageSize));
    const snapshot = await getDocs(query(toursCollection, ...constraints));
    const items = applyViewerPrivacy(
      snapshot.docs
        .map((item) => normalizeTour(item.data() as Record<string, unknown>, item.id))
        .filter(isVisibleTour),
      viewerRole,
    );
    return {
      items,
      nextCursor: snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : undefined,
    };
  },
  /** Activa la bandera de cancelación manual. El estado calculado será `'cancelado'` en lecturas futuras. */
  async cancelTour(tourId: string): Promise<void> {
    await updateDoc(doc(db, "tours", tourId), { cancelado: true, actualizadoEn: serverTimestamp() });
  },
  /** Revierte la cancelación manual de un tour. El estado volverá a calcularse según fechas. */
  async uncancelTour(tourId: string): Promise<void> {
    await updateDoc(doc(db, "tours", tourId), { cancelado: false, actualizadoEn: serverTimestamp() });
  },
};
