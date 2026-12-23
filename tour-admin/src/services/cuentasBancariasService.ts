import { addDoc, collection, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc } from "firebase/firestore";
import type { CuentaBancaria, CuentaBancariaInput } from "@/types/cuentaBancaria.types";
import { sanitizarCuentaBancaria } from "@/utils/cuentaBancaria.utils";
import { db } from "./firebase";
import { timestampToDate } from "./firestoreMappers";
import { ServiceError } from "./serviceErrors";

const COLLECTION_NAME = "cuentasBancarias";
const MAX_CUENTAS_ADMIN = 50;

function mapCuenta(id: string, data: Record<string, unknown>): CuentaBancaria {
  const normalized = timestampToDate(data);
  return {
    id,
    banco: String(normalized.banco ?? ""),
    titular: String(normalized.titular ?? ""),
    tipoCuenta: normalized.tipoCuenta === "corriente" ? "corriente" : "ahorro",
    numeroCuenta: String(normalized.numeroCuenta ?? ""),
    activo: normalized.activo !== false,
    creadoEn: normalized.creadoEn instanceof Date ? normalized.creadoEn : new Date(),
    actualizadoEn: normalized.actualizadoEn instanceof Date ? normalized.actualizadoEn : new Date(),
  };
}

async function runOrThrow<T>(accion: string, operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    console.error(`[cuentasBancariasService] ${accion}`, error);
    throw new ServiceError(`No fue posible ${accion}. Revisá tu conexión e intentá de nuevo.`);
  }
}

export const cuentasBancariasService = {
  list(): Promise<CuentaBancaria[]> {
    return runOrThrow("cargar las cuentas bancarias", async () => {
      const snapshot = await getDocs(query(collection(db, COLLECTION_NAME), orderBy("banco", "asc"), limit(MAX_CUENTAS_ADMIN)));
      return snapshot.docs.map((item) => mapCuenta(item.id, item.data()));
    });
  },

  create(input: CuentaBancariaInput): Promise<void> {
    return runOrThrow("crear la cuenta bancaria", async () => {
      await addDoc(collection(db, COLLECTION_NAME), {
        ...sanitizarCuentaBancaria(input),
        activo: true,
        creadoEn: serverTimestamp(),
        actualizadoEn: serverTimestamp(),
      });
    });
  },

  update(id: string, input: CuentaBancariaInput): Promise<void> {
    return runOrThrow("actualizar la cuenta bancaria", async () => {
      await updateDoc(doc(db, COLLECTION_NAME, id), {
        ...sanitizarCuentaBancaria(input),
        actualizadoEn: serverTimestamp(),
      });
    });
  },

  setActive(id: string, isActive: boolean): Promise<void> {
    return runOrThrow(isActive ? "activar la cuenta bancaria" : "desactivar la cuenta bancaria", async () => {
      await updateDoc(doc(db, COLLECTION_NAME, id), { activo: isActive, actualizadoEn: serverTimestamp() });
    });
  },
};
