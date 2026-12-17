import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { MAX_INSTRUCCIONES_EFECTIVO } from "@/utils/cuentaBancaria.utils";
import { db } from "./firebase";
import { ServiceError } from "./serviceErrors";

const COLLECTION_NAME = "configuracion_pagos";
const DOCUMENT_ID = "general";

export const configuracionPagosService = {
  async getInstruccionesEfectivo(): Promise<string> {
    try {
      const snapshot = await getDoc(doc(db, COLLECTION_NAME, DOCUMENT_ID));
      const value = snapshot.data()?.instruccionesEfectivo;
      return typeof value === "string" ? value : "";
    } catch (error) {
      console.error("[configuracionPagosService] getInstruccionesEfectivo", error);
      throw new ServiceError("No fue posible cargar las instrucciones de efectivo. Intentá de nuevo.");
    }
  },

  async saveInstruccionesEfectivo(texto: string): Promise<void> {
    const instrucciones = texto.trim();
    if (instrucciones.length > MAX_INSTRUCCIONES_EFECTIVO) {
      throw new ServiceError(`Las instrucciones no pueden superar ${MAX_INSTRUCCIONES_EFECTIVO} caracteres.`);
    }
    try {
      await setDoc(
        doc(db, COLLECTION_NAME, DOCUMENT_ID),
        { instruccionesEfectivo: instrucciones, actualizadoEn: serverTimestamp() },
        { merge: true },
      );
    } catch (error) {
      console.error("[configuracionPagosService] saveInstruccionesEfectivo", error);
      throw new ServiceError("No fue posible guardar las instrucciones de efectivo. Intentá de nuevo.");
    }
  },
};
