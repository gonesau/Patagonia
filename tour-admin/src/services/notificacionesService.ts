import { httpsCallable } from "firebase/functions";
import { getFirebaseFunctions } from "./firebase";

export const notificacionesService = {
  async sendManualReminder(tourId: string, mensajePersonalizado: string, inscripcionIds?: string[]) {
    const callable = httpsCallable(getFirebaseFunctions(), "enviarRecordatorioManual");
    await callable({ tourId, mensajePersonalizado, inscripcionIds });
    return { ok: true };
  },
  async sendPhotosLink(tourId: string, mensajePersonalizado: string, inscripcionIds?: string[]) {
    const callable = httpsCallable(getFirebaseFunctions(), "enviarLinkFotos");
    await callable({ tourId, mensajePersonalizado, inscripcionIds });
    return { ok: true };
  },
  async createDriveFolder(tourId: string) {
    const callable = httpsCallable(getFirebaseFunctions(), "crearCarpetaDrive");
    const result = await callable({ tourId });
    return result.data as { url: string; folderId: string };
  },
};
