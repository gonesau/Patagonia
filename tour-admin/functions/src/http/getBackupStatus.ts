import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../shared/firebaseAdmin";
import { assertBackupPermission, getFirestoreAdmin } from "../shared/backupConfig";
import { readPayload } from "../shared/callableInput";

const MAX_BACKUP_ID_LENGTH = 128;

export const getBackupStatus = onCall(async (request) => {
  await assertBackupPermission(request, "view");

  const payload = readPayload(request.data);
  const backupId = typeof payload.backupId === "string" ? payload.backupId.trim() : "";
  if (!backupId || backupId.length > MAX_BACKUP_ID_LENGTH || backupId.includes("/")) {
    throw new HttpsError("invalid-argument", "backupId es obligatorio.");
  }

  const docRef = adminDb.collection("backups").doc(backupId);
  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    throw new HttpsError("not-found", "No se encontró la copia de seguridad.");
  }

  const data = snapshot.data()!;
  const currentStatus = typeof data.status === "string" ? data.status : "unknown";
  const operationName = typeof data.firestoreOperationName === "string" ? data.firestoreOperationName : null;

  if (currentStatus !== "pending" || !operationName) {
    return { status: currentStatus };
  }

  const firestore = await getFirestoreAdmin();
  const operationResponse = await firestore.projects.databases.operations.get({ name: operationName });
  const operation = operationResponse.data;

  if (!operation.done) {
    return { status: "pending" };
  }

  const failed = Boolean(operation.error);
  const nextStatus = failed ? "failed" : "completed";
  await docRef.update({
    status: nextStatus,
    completedAt: FieldValue.serverTimestamp(),
    ...(failed ? { errorMessage: operation.error?.message ?? "La exportación falló." } : {}),
  });

  return { status: nextStatus };
});
