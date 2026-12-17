import { logger } from "firebase-functions";
import { onCall, HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../shared/firebaseAdmin";
import {
  assertBackupPermission,
  buildRestorableCollectionIds,
  getBackupBucketName,
  getDatabaseResourceName,
  getFirestoreAdmin,
  getSourceStorageBucketName,
  restoreStorageObjects,
} from "../shared/backupConfig";

const CONFIRMATION_KEYWORD = "RESTAURAR";

function toRestoreError(error: unknown): HttpsError {
  logger.error("restoreBackup failed", { error });
  return new HttpsError("internal", "No fue posible restaurar la copia de seguridad.");
}

async function listRestorableCollectionIds(): Promise<string[]> {
  const liveCollections = await adminDb.listCollections();
  return buildRestorableCollectionIds(liveCollections.map((collection) => collection.id));
}

export async function restoreBackupHandler(
  request: CallableRequest,
): Promise<{ operationName: string | null; storageFilesRestored: number }> {
  await assertBackupPermission(request, "update");

  const { backupId, confirm } = (request.data ?? {}) as { backupId?: unknown; confirm?: unknown };
  if (typeof backupId !== "string" || !backupId.trim() || backupId.includes("/")) {
    throw new HttpsError("invalid-argument", "backupId es obligatorio.");
  }
  if (confirm !== CONFIRMATION_KEYWORD) {
    throw new HttpsError("failed-precondition", "Debes confirmar la restauración para continuar.");
  }

  const snapshot = await adminDb.collection("backups").doc(backupId).get();
  if (!snapshot.exists) {
    throw new HttpsError("not-found", "No se encontró la copia de seguridad.");
  }

  const data = snapshot.data()!;
  const firestoreExportPath = typeof data.firestoreExportPath === "string" ? data.firestoreExportPath : null;
  if (!firestoreExportPath) {
    throw new HttpsError("failed-precondition", "La copia de seguridad no tiene una exportación válida.");
  }
  if (data.status !== "completed") {
    throw new HttpsError("failed-precondition", "Solo se puede restaurar una copia completada.");
  }

  try {
    const firestore = await getFirestoreAdmin();
    const collectionIds = await listRestorableCollectionIds();
    const importResponse = await firestore.projects.databases.importDocuments({
      name: getDatabaseResourceName(),
      requestBody: { inputUriPrefix: firestoreExportPath, collectionIds },
    });
    const operationName = importResponse.data.name ?? null;

    const storageFilesRestored = await restoreStorageObjects(
      getBackupBucketName(),
      `backups/${backupId}/storage`,
      getSourceStorageBucketName(),
    );

    await adminDb.collection("auditoria").add({
      usuarioId: request.auth!.uid,
      usuarioEmail: request.auth!.token.email ?? "",
      accion: "update",
      entidad: "backup",
      entidadId: backupId,
      detalle: "Restauración desde copia de seguridad",
      timestamp: FieldValue.serverTimestamp(),
    });

    logger.info("restoreBackup ok", { uid: request.auth!.uid, backupId, collectionCount: collectionIds.length });
    return { operationName, storageFilesRestored };
  } catch (error) {
    throw toRestoreError(error);
  }
}

export const restoreBackup = onCall({ timeoutSeconds: 540, memory: "512MiB" }, restoreBackupHandler);
