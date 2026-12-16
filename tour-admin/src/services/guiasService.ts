import {
  addDoc,
  collection,
  getDoc,
  getDocs,
  limit as queryLimit,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  doc,
  type QueryConstraint,
} from "firebase/firestore";
import type { Guia } from "@/types/guia.types";
import { db } from "./firebase";
import { ServiceError } from "./serviceErrors";
import { DEFAULT_PAGE_SIZE, type PaginatedResult, type PaginationParams } from "./pagination";

const guiasCollection = collection(db, "guias");

async function ensureUniqueEmail(email: string, excludeId?: string): Promise<void> {
  const emailQuery = query(guiasCollection, where("email", "==", email), limit(1));
  const snapshot = await getDocs(emailQuery);
  const first = snapshot.docs[0];
  if (first && first.id !== excludeId) {
    throw new ServiceError("Ya existe un guía registrado con ese correo.");
  }
}

function isVisibleGuia(item: Guia): boolean {
  return (item.activo ?? true) === true && !item.eliminadoDefinitivamente;
}

export const guiasService = {
  async getById(guiaId: string): Promise<Guia | null> {
    const snapshot = await getDoc(doc(db, "guias", guiaId));
    if (!snapshot.exists()) {
      return null;
    }
    const guia = { id: snapshot.id, ...snapshot.data() } as Guia;
    return isVisibleGuia(guia) ? guia : null;
  },
  async list(): Promise<Guia[]> {
    const listQuery = query(guiasCollection, orderBy("creadoEn", "desc"));
    const snapshot = await getDocs(listQuery);
    return snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }) as Guia)
      .filter(isVisibleGuia);
  },
  async create(data: Omit<Guia, "id" | "creadoEn">): Promise<void> {
    await ensureUniqueEmail(data.email);
    await addDoc(guiasCollection, { ...data, creadoEn: serverTimestamp() });
  },
  async update(guiaId: string, data: Partial<Guia>): Promise<void> {
    if (data.email) {
      await ensureUniqueEmail(data.email, guiaId);
    }
    await updateDoc(doc(db, "guias", guiaId), data);
  },
  async listPage(options: PaginationParams = {}): Promise<PaginatedResult<Guia>> {
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    const constraints: QueryConstraint[] = [orderBy("creadoEn", "desc"), queryLimit(pageSize)];
    if (options.cursor) {
      constraints.splice(1, 0, startAfter(options.cursor));
    }
    const snapshot = await getDocs(query(guiasCollection, ...constraints));
    const items = snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }) as Guia)
      .filter(isVisibleGuia);
    return {
      items,
      nextCursor: snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : undefined,
    };
  },
};
