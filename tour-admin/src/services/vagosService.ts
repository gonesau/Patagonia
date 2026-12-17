import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  doc,
  getDoc,
  type QueryConstraint,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import type { Vago } from "@/types/vago.types";
import { db } from "./firebase";
import { ServiceError } from "./serviceErrors";
import { DEFAULT_PAGE_SIZE, type PaginatedResult } from "./pagination";

const vagosCollection = collection(db, "vagos");
const SEARCH_PREFIXES_LIMIT = 40;

type VagoWritableFields = Omit<Vago, "id" | "creadoEn" | "guiaIdsConAcceso">;

function isVisibleVago(item: Vago): boolean {
  return (item.activo ?? true) === true && !item.eliminadoDefinitivamente;
}

function mapVagoDocument(snapshot: QueryDocumentSnapshot<DocumentData>): Vago {
  return { id: snapshot.id, ...snapshot.data() } as Vago;
}

function matchesSearchTerm(item: Vago, normalizedTerm: string): boolean {
  return normalizedTerm === "" || (item.searchPrefixes ?? []).includes(normalizedTerm);
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function buildSearchPrefixes(
  data: Pick<Vago, "nombre" | "apellido"> & { email?: string; telefono?: string },
): string[] {
  const base = [data.nombre, data.apellido, data.email, data.telefono]
    .filter((value): value is string => Boolean(value?.trim()))
    .map(normalizeSearchText);
  const prefixes = new Set<string>();
  for (const item of base) {
    for (let index = 1; index <= item.length; index += 1) {
      prefixes.add(item.slice(0, index));
      if (prefixes.size >= SEARCH_PREFIXES_LIMIT) {
        return Array.from(prefixes);
      }
    }
  }
  return Array.from(prefixes);
}

async function ensureUniqueDui(dui: string, excludeId?: string): Promise<void> {
  const normalizedDui = dui.trim();
  if (!normalizedDui) {
    return;
  }
  const duiQuery = query(vagosCollection, where("duiNormalizado", "==", normalizedDui), limit(1));
  const snapshot = await getDocs(duiQuery);
  const first = snapshot.docs[0];
  if (first && first.id !== excludeId) {
    throw new ServiceError("Ya existe un vago registrado con ese DUI.");
  }
}

function camposNormalizados(data: { email?: string; telefono?: string; telefonoWhatsapp?: string; dui?: string }) {
  return {
    ...(data.email ? { emailNormalizado: data.email.trim().toLowerCase() } : {}),
    ...(data.telefono ? { telefonoNormalizado: data.telefono } : {}),
    ...(data.telefonoWhatsapp ? { telefonoWhatsappNormalizado: data.telefonoWhatsapp } : {}),
    ...(data.dui ? { duiNormalizado: data.dui } : {}),
  };
}

async function ensureUniqueEmail(email: string, excludeId?: string): Promise<void> {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) {
    return;
  }
  const emailQuery = query(vagosCollection, where("email", "==", normalizedEmail), limit(1));
  const snapshot = await getDocs(emailQuery);
  const first = snapshot.docs[0];
  if (first && first.id !== excludeId) {
    throw new ServiceError("Ya existe un vago registrado con ese correo.");
  }
}

export const vagosService = {
  async list(searchTerm = ""): Promise<Vago[]> {
    const page = await this.listPage({ searchTerm, pageSize: 100 });
    return page.items;
  },

  async getById(id: string): Promise<Vago | null> {
    const vagoRef = doc(db, "vagos", id);
    const snapshot = await getDoc(vagoRef);
    if (!snapshot.exists()) {
      return null;
    }
    return { id: snapshot.id, ...snapshot.data() } as Vago;
  },

  async create(data: VagoWritableFields): Promise<void> {
    if (data.email) {
      await ensureUniqueEmail(data.email);
    }
    if (data.dui) {
      await ensureUniqueDui(data.dui);
    }
    await addDoc(vagosCollection, {
      ...data,
      ...camposNormalizados(data),
      searchPrefixes: buildSearchPrefixes(data),
      creadoEn: serverTimestamp(),
    });
  },

  async update(vagoId: string, data: Partial<VagoWritableFields>): Promise<void> {
    if (data.email) {
      await ensureUniqueEmail(data.email, vagoId);
    }
    if (data.dui) {
      await ensureUniqueDui(data.dui, vagoId);
    }
    const vagoRef = doc(db, "vagos", vagoId);
    const patchData: Partial<Vago> & { searchPrefixes?: string[] } = {
      ...data,
      ...camposNormalizados(data),
    };
    if (data.nombre || data.apellido || data.email || data.telefono) {
      const snapshot = await getDoc(vagoRef);
      const currentData = snapshot.exists() ? (snapshot.data() as Vago) : undefined;
      if (currentData) {
        patchData.searchPrefixes = buildSearchPrefixes({
          nombre: data.nombre ?? currentData.nombre,
          apellido: data.apellido ?? currentData.apellido,
          email: data.email ?? currentData.email,
          telefono: data.telefono ?? currentData.telefono,
        });
      }
    }
    await updateDoc(vagoRef, patchData);
  },
  async listPage(options: {
    searchTerm?: string;
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData>;
    nivelExperienciaId?: string;
  }): Promise<PaginatedResult<Vago>> {
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    const normalizedTerm = normalizeSearchText(options.searchTerm ?? "");
    const constraints: QueryConstraint[] = [];
    if (normalizedTerm) {
      constraints.push(where("searchPrefixes", "array-contains", normalizedTerm));
    } else if (options.nivelExperienciaId) {
      constraints.push(where("nivelExperienciaId", "==", options.nivelExperienciaId));
    }
    constraints.push(orderBy("creadoEn", "desc"));
    if (options.cursor) {
      constraints.push(startAfter(options.cursor));
    }
    constraints.push(limit(pageSize));
    const snapshot = await getDocs(query(vagosCollection, ...constraints));
    const items = snapshot.docs.map(mapVagoDocument).filter(isVisibleVago);
    return {
      items,
      nextCursor: snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : undefined,
    };
  },

  /**
   * Restricted roles (guides) can only read vagos enrolled in their assigned tours. The rules
   * require the array-contains filter on guiaIdsConAcceso, so unfiltered listings are denied.
   * Firestore allows a single array-contains per query, hence the search term is applied locally.
   */
  async listPageAssignedToGuia(
    guiaId: string,
    options: { searchTerm?: string; pageSize?: number; cursor?: QueryDocumentSnapshot<DocumentData> } = {},
  ): Promise<PaginatedResult<Vago>> {
    if (!guiaId.trim()) {
      return { items: [] };
    }
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    const normalizedTerm = normalizeSearchText(options.searchTerm ?? "");
    const constraints: QueryConstraint[] = [
      where("guiaIdsConAcceso", "array-contains", guiaId),
      where("activo", "==", true),
      orderBy("creadoEn", "desc"),
    ];
    if (options.cursor) {
      constraints.push(startAfter(options.cursor));
    }
    constraints.push(limit(pageSize));
    const snapshot = await getDocs(query(vagosCollection, ...constraints));
    const items = snapshot.docs
      .map(mapVagoDocument)
      .filter(isVisibleVago)
      .filter((item) => matchesSearchTerm(item, normalizedTerm));
    return {
      items,
      nextCursor: snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : undefined,
    };
  },
};
