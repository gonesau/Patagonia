import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "../shared/firebaseAdmin.js";

export const REGISTRO_RATE_LIMITS_COLLECTION = "registro_rate_limits";

export interface IncrementarContadorInput {
  claveHash: string;
  expiraEn: Date;
}

export interface RateLimitRepository {
  incrementar(input: IncrementarContadorInput): Promise<number>;
}

function contadorActual(data: FirebaseFirestore.DocumentData | undefined): number {
  const valor = data?.contador;
  return typeof valor === "number" && Number.isFinite(valor) && valor > 0 ? valor : 0;
}

export const firestoreRateLimitRepository: RateLimitRepository = {
  async incrementar({ claveHash, expiraEn }) {
    const ref = adminDb.collection(REGISTRO_RATE_LIMITS_COLLECTION).doc(claveHash);
    return adminDb.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      const siguiente = contadorActual(snapshot.data()) + 1;
      tx.set(ref, { contador: siguiente, expiraEn: Timestamp.fromDate(expiraEn) });
      return siguiente;
    });
  },
};

export function crearRateLimitRepositoryEnMemoria(): RateLimitRepository & { contadores: Map<string, number> } {
  const contadores = new Map<string, number>();
  return {
    contadores,
    async incrementar({ claveHash }) {
      const siguiente = (contadores.get(claveHash) ?? 0) + 1;
      contadores.set(claveHash, siguiente);
      return siguiente;
    },
  };
}
