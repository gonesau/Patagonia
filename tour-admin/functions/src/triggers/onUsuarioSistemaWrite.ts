import { logger } from "firebase-functions";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { getAuth } from "firebase-admin/auth";
import "../shared/firebaseAdmin";
import { clearCustomClaims, revokeUserSessions, setAuthUserDisabled } from "../shared/userSessions";

export type UsuarioSistemaData = Record<string, unknown> | undefined;

interface AccessProfile {
  isActive: boolean;
  rol: string;
  guiaId: string | null;
}

function readAccessProfile(data: UsuarioSistemaData): AccessProfile | null {
  if (!data) {
    return null;
  }
  const rol = typeof data.rol === "string" ? data.rol.trim() : "";
  const guiaId = typeof data.guiaId === "string" && data.guiaId.length > 0 ? data.guiaId : null;
  const isActive = data.activo === true && data.eliminadoDefinitivamente !== true && rol.length > 0;
  return { isActive, rol, guiaId };
}

async function revokeAccess(userId: string): Promise<void> {
  await clearCustomClaims(userId);
  await setAuthUserDisabled(userId, true);
  await revokeUserSessions(userId);
  logger.info("Acceso del usuario revocado", { userId });
}

async function grantAccess(userId: string, profile: AccessProfile, wasActive: boolean): Promise<void> {
  if (!wasActive) {
    await setAuthUserDisabled(userId, false);
  }
  await getAuth().setCustomUserClaims(userId, { rol: profile.rol, guiaId: profile.guiaId });
  logger.info("Custom claims sincronizados", { userId, rol: profile.rol, guiaId: profile.guiaId });
}

function hasAccessScopeChanged(before: AccessProfile, after: AccessProfile): boolean {
  return before.rol !== after.rol || before.guiaId !== after.guiaId;
}

export async function syncUsuarioSistemaAccess(
  userId: string,
  beforeData: UsuarioSistemaData,
  afterData: UsuarioSistemaData,
): Promise<void> {
  const before = readAccessProfile(beforeData);
  const after = readAccessProfile(afterData);
  const wasActive = before?.isActive === true;

  if (!after || !after.isActive) {
    await revokeAccess(userId);
    return;
  }

  await grantAccess(userId, after, wasActive);
  if (before && wasActive && hasAccessScopeChanged(before, after)) {
    await revokeUserSessions(userId);
    logger.info("Sesiones revocadas por cambio de rol o guia", { userId });
  }
}

export const onUsuarioSistemaWrite = onDocumentWritten("usuarios_sistema/{userId}", async (event) => {
  await syncUsuarioSistemaAccess(
    event.params.userId,
    event.data?.before.data(),
    event.data?.after.data(),
  );
});
