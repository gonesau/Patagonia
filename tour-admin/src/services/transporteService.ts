import {
  addDoc,
  collection,
  deleteField,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  doc,
} from "firebase/firestore";
import type { Transporte } from "@/types/transporte.types";
import { db } from "./firebase";
import { ServiceError } from "./serviceErrors";

const transporteCollection = collection(db, "transporte");
const TRANSPORTE_LIST_LIMIT = 200;

async function ensureUniquePlaca(placa: string, excludeId?: string): Promise<void> {
  const placaQuery = query(transporteCollection, where("placa", "==", placa), limit(1));
  const snapshot = await getDocs(placaQuery);
  const first = snapshot.docs[0];
  if (first && first.id !== excludeId) {
    throw new ServiceError("La placa ya está registrada.");
  }
}

function isVisibleTransporte(item: Transporte): boolean {
  return (item.activo ?? true) === true && !item.eliminadoDefinitivamente;
}

export const transporteService = {
  async getById(transporteId: string): Promise<Transporte | null> {
    const snapshot = await getDoc(doc(db, "transporte", transporteId));
    if (!snapshot.exists()) {
      return null;
    }
    const transporte = { id: snapshot.id, ...snapshot.data() } as Transporte;
    return isVisibleTransporte(transporte) ? transporte : null;
  },
  async list(): Promise<Transporte[]> {
    const listQuery = query(transporteCollection, orderBy("empresa", "asc"), limit(TRANSPORTE_LIST_LIMIT));
    const snapshot = await getDocs(listQuery);
    return snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }) as Transporte)
      .filter(isVisibleTransporte);
  },
  async create(data: Omit<Transporte, "id">): Promise<void> {
    await ensureUniquePlaca(data.placa);
    await addDoc(transporteCollection, { ...data, creadoEn: serverTimestamp() });
  },
  async update(transporteId: string, data: Partial<Transporte>): Promise<void> {
    if (data.placa) {
      await ensureUniquePlaca(data.placa, transporteId);
    }
    await updateDoc(doc(db, "transporte", transporteId), {
      ...data,
      tipoCombustible: deleteField(),
      seguroPoliza: deleteField(),
      seguroVence: deleteField(),
    });
  },
};
