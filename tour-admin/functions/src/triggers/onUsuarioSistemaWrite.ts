import { logger } from "firebase-functions";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { getAuth } from "firebase-admin/auth";
import "../shared/firebaseAdmin";

export const onUsuarioSistemaWrite = onDocumentWritten(
  "usuarios_sistema/{userId}",
  async (event) => {
    const userId = event.params.userId;
    const after = event.data?.after.data();

    if (!after) {
      await limpiarClaims(userId);
      return;
    }

    const rol = typeof after.rol === "string" ? after.rol.trim() : "";
    const activo = Boolean(after.activo);

    if (!activo || !rol) {
      await limpiarClaims(userId);
      return;
    }

    const guiaId = typeof after.guiaId === "string" && after.guiaId.length > 0 ? after.guiaId : null;
    await getAuth().setCustomUserClaims(userId, { rol, guiaId });
    logger.info("Custom claims sincronizados", { userId, rol, guiaId });
  },
);

async function limpiarClaims(userId: string): Promise<void> {
  try {
    await getAuth().setCustomUserClaims(userId, null);
    logger.info("Custom claims removidos", { userId });
  } catch (error) {
    logger.warn("No fue posible limpiar custom claims", { userId, error });
  }
}
