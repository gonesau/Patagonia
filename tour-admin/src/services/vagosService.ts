import {
  addDoc,
  collection,
  deleteField,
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

function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

async function ensureUniqueDui(dui: string, excludeId?: string): Promise<void> {
  const normalizedDui = onlyDigits(dui);
  if (!normalizedDui) {
    return;
  }
  const duiQuery = query(vagosCollection, where("duiNormalizado", "==", normalizedDui), limit(5));
  const snapshot = await getDocs(duiQuery);
  const conflict = snapshot.docs.find(
    (item) => item.id !== excludeId && !item.data().eliminadoDefinitivamente,
  );
  if (conflict) {
    throw new ServiceError("Ya existe un vago registrado con ese DUI.");
  }
}

function camposNormalizados(data: { email?: string; telefono?: string; telefonoWhatsapp?: string; dui?: string }) {
  return {
    ...(data.email ? { emailNormalizado: data.email.trim().toLowerCase() } : {}),
    ...(data.telefono ? { telefonoNormalizado: onlyDigits(data.telefono) || data.telefono } : {}),
    ...(data.telefonoWhatsapp
      ? { telefonoWhatsappNormalizado: onlyDigits(data.telefonoWhatsapp) || data.telefonoWhatsapp }
      : {}),
    ...(data.dui ? { duiNormalizado: onlyDigits(data.dui) || data.dui } : {}),
  };
}

async function ensureUniqueEmail(email: string, excludeId?: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    return;
  }
  const emailQuery = query(vagosCollection, where("emailNormalizado", "==", normalizedEmail), limit(5));
  const snapshot = await getDocs(emailQuery);
  const conflict = snapshot.docs.find(
    (item) => item.id !== excludeId && !item.data().eliminadoDefinitivamente,
  );
  if (conflict) {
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
    const patchData: Record<string, unknown> = {
      ...data,
      ...camposNormalizados(data),
    };
    if ("email" in data && !data.email) {
      patchData.email = deleteField();
      patchData.emailNormalizado = deleteField();
    }
    if ("dui" in data && !data.dui) {
      patchData.dui = deleteField();
      patchData.duiNormalizado = deleteField();
    }
    if ("telefonoWhatsapp" in data && !data.telefonoWhatsapp) {
      patchData.telefonoWhatsapp = deleteField();
      patchData.telefonoWhatsappNormalizado = deleteField();
    }
    if ("nombre" in data || "apellido" in data || "email" in data || "telefono" in data) {
      const snapshot = await getDoc(vagoRef);
      const currentData = snapshot.exists() ? (snapshot.data() as Vago) : undefined;
      if (currentData) {
        patchData.searchPrefixes = buildSearchPrefixes({
          nombre: data.nombre ?? currentData.nombre,
          apellido: data.apellido ?? currentData.apellido,
          email: "email" in data ? data.email : currentData.email,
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
