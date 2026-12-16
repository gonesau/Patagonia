import { logger } from "firebase-functions";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { assertCallablePermission } from "../shared/authorization";
import { adminDb } from "../shared/firebaseAdmin";
import { sendEmail } from "../shared/emailService";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sanitizeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isAuthUserNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "auth/user-not-found"
  );
}

function mapAuthError(error: unknown): HttpsError {
  if (error instanceof HttpsError) {
    return error;
  }
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: string }).code ?? "")
      : "";
  if (code === "auth/email-already-exists") {
    return new HttpsError("already-exists", "Ya existe un usuario de autenticación con ese correo.");
  }
  if (code === "auth/invalid-email") {
    return new HttpsError("invalid-argument", "El correo no es válido.");
  }
  logger.error("createSystemUser auth error", { code, error });
  return new HttpsError("internal", "No fue posible crear el usuario de autenticación.");
}

export const createSystemUser = onCall(async (request) => {
  await assertCallablePermission(request, "usuarios", "create");

  const { email, nombre, rol, guiaId, sendInvitation } = request.data as {
    email?: string;
    nombre?: string;
    rol?: string;
    guiaId?: string;
    sendInvitation?: boolean;
  };

  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const normalizedNombre = typeof nombre === "string" ? nombre.trim() : "";
  const roleId = typeof rol === "string" ? rol.trim() : "";

  if (!normalizedEmail || !EMAIL_PATTERN.test(normalizedEmail) || !normalizedNombre || !roleId) {
    throw new HttpsError("invalid-argument", "email, nombre y rol son obligatorios.");
  }

  const roleSnap = await adminDb.collection("roles").doc(roleId).get();
  if (!roleSnap.exists) {
    const { getDefaultRoleRecord } = await import("../shared/defaultRoles.js");
    if (!getDefaultRoleRecord(roleId)) {
      throw new HttpsError("invalid-argument", "El rol indicado no existe.");
    }
  } else if (roleSnap.data()?.activo === false) {
    throw new HttpsError("failed-precondition", "El rol indicado está inactivo.");
  }

  let userRecord;
  try {
    try {
      userRecord = await getAuth().getUserByEmail(normalizedEmail);
      logger.info("createSystemUser reusing auth user", { uid: userRecord.uid, email: normalizedEmail });
    } catch (error) {
      if (!isAuthUserNotFound(error)) {
        throw mapAuthError(error);
      }
      const temporaryPassword = `${Math.random().toString(36).slice(-12)}Aa1!`;
      userRecord = await getAuth().createUser({
        email: normalizedEmail,
        displayName: normalizedNombre,
        password: temporaryPassword,
        emailVerified: false,
      });
      logger.info("createSystemUser created auth user", { uid: userRecord.uid, email: normalizedEmail });
    }
  } catch (error) {
    throw mapAuthError(error);
  }

  const profileRef = adminDb.collection("usuarios_sistema").doc(userRecord.uid);
  const existingProfile = await profileRef.get();
  if (existingProfile.exists && existingProfile.data()?.activo === true) {
    throw new HttpsError("already-exists", "Ya existe un usuario del sistema activo con ese correo.");
  }

  await profileRef.set(
    {
      email: normalizedEmail,
      nombre: normalizedNombre,
      rol: roleId,
      guiaId: guiaId ?? null,
      activo: true,
      invitacionPendiente: Boolean(sendInvitation),
      eliminadoDefinitivamente: false,
      actualizadoEn: FieldValue.serverTimestamp(),
      ...(existingProfile.exists ? {} : { creadoEn: FieldValue.serverTimestamp() }),
    },
    { merge: true },
  );

  let invitationSent = false;
  if (sendInvitation) {
    const inviteUrl = process.env.APP_INVITE_URL?.trim();
    if (!inviteUrl) {
      logger.warn("createSystemUser missing APP_INVITE_URL; user created without invitation email", {
        uid: userRecord.uid,
      });
    } else {
      try {
        const safeName = sanitizeHtmlText(normalizedNombre);
        const safeRole = sanitizeHtmlText(roleId);
        const safeUrl = sanitizeHtmlText(inviteUrl);
        await sendEmail({
          to: normalizedEmail,
          subject: "Invitación de acceso a Patagonia",
          htmlBody: `<p>Hola ${safeName},</p><p>Se te ha creado acceso al sistema Patagonia con rol <strong>${safeRole}</strong>.</p><p>Ingresá con Google en: <a href="${safeUrl}">${safeUrl}</a></p>`,
        });
        invitationSent = true;
      } catch (error) {
        logger.error("createSystemUser invitation email failed", { uid: userRecord.uid, error });
      }
    }
  }

  return { uid: userRecord.uid, invitationSent };
});
