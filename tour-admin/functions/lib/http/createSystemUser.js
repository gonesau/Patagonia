"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSystemUser = void 0;
exports.sanitizeHtmlText = sanitizeHtmlText;
exports.isAuthUserNotFound = isAuthUserNotFound;
const firebase_functions_1 = require("firebase-functions");
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const auth_1 = require("firebase-admin/auth");
const authorization_1 = require("../shared/authorization");
const firebaseAdmin_1 = require("../shared/firebaseAdmin");
const emailService_1 = require("../shared/emailService");
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function sanitizeHtmlText(value) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
function isAuthUserNotFound(error) {
    return (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "auth/user-not-found");
}
function mapAuthError(error) {
    if (error instanceof https_1.HttpsError) {
        return error;
    }
    const code = typeof error === "object" && error !== null && "code" in error
        ? String(error.code ?? "")
        : "";
    if (code === "auth/email-already-exists") {
        return new https_1.HttpsError("already-exists", "Ya existe un usuario de autenticación con ese correo.");
    }
    if (code === "auth/invalid-email") {
        return new https_1.HttpsError("invalid-argument", "El correo no es válido.");
    }
    firebase_functions_1.logger.error("createSystemUser auth error", { code, error });
    return new https_1.HttpsError("internal", "No fue posible crear el usuario de autenticación.");
}
exports.createSystemUser = (0, https_1.onCall)(async (request) => {
    await (0, authorization_1.assertCallablePermission)(request, "usuarios", "create");
    const { email, nombre, rol, guiaId, sendInvitation } = request.data;
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const normalizedNombre = typeof nombre === "string" ? nombre.trim() : "";
    const roleId = typeof rol === "string" ? rol.trim() : "";
    if (!normalizedEmail || !EMAIL_PATTERN.test(normalizedEmail) || !normalizedNombre || !roleId) {
        throw new https_1.HttpsError("invalid-argument", "email, nombre y rol son obligatorios.");
    }
    const roleSnap = await firebaseAdmin_1.adminDb.collection("roles").doc(roleId).get();
    if (!roleSnap.exists) {
        const { getDefaultRoleRecord } = await import("../shared/defaultRoles.js");
        if (!getDefaultRoleRecord(roleId)) {
            throw new https_1.HttpsError("invalid-argument", "El rol indicado no existe.");
        }
    }
    else if (roleSnap.data()?.activo === false) {
        throw new https_1.HttpsError("failed-precondition", "El rol indicado está inactivo.");
    }
    let userRecord;
    try {
        try {
            userRecord = await (0, auth_1.getAuth)().getUserByEmail(normalizedEmail);
            firebase_functions_1.logger.info("createSystemUser reusing auth user", { uid: userRecord.uid, email: normalizedEmail });
        }
        catch (error) {
            if (!isAuthUserNotFound(error)) {
                throw mapAuthError(error);
            }
            const temporaryPassword = `${Math.random().toString(36).slice(-12)}Aa1!`;
            userRecord = await (0, auth_1.getAuth)().createUser({
                email: normalizedEmail,
                displayName: normalizedNombre,
                password: temporaryPassword,
                emailVerified: false,
            });
            firebase_functions_1.logger.info("createSystemUser created auth user", { uid: userRecord.uid, email: normalizedEmail });
        }
    }
    catch (error) {
        throw mapAuthError(error);
    }
    const profileRef = firebaseAdmin_1.adminDb.collection("usuarios_sistema").doc(userRecord.uid);
    const existingProfile = await profileRef.get();
    if (existingProfile.exists && existingProfile.data()?.activo === true) {
        throw new https_1.HttpsError("already-exists", "Ya existe un usuario del sistema activo con ese correo.");
    }
    await profileRef.set({
        email: normalizedEmail,
        nombre: normalizedNombre,
        rol: roleId,
        guiaId: guiaId ?? null,
        activo: true,
        invitacionPendiente: Boolean(sendInvitation),
        eliminadoDefinitivamente: false,
        actualizadoEn: firestore_1.FieldValue.serverTimestamp(),
        ...(existingProfile.exists ? {} : { creadoEn: firestore_1.FieldValue.serverTimestamp() }),
    }, { merge: true });
    let invitationSent = false;
    if (sendInvitation) {
        const inviteUrl = process.env.APP_INVITE_URL?.trim();
        if (!inviteUrl) {
            firebase_functions_1.logger.warn("createSystemUser missing APP_INVITE_URL; user created without invitation email", {
                uid: userRecord.uid,
            });
        }
        else {
            try {
                const safeName = sanitizeHtmlText(normalizedNombre);
                const safeRole = sanitizeHtmlText(roleId);
                const safeUrl = sanitizeHtmlText(inviteUrl);
                await (0, emailService_1.sendEmail)({
                    to: normalizedEmail,
                    subject: "Invitación de acceso a Patagonia",
                    htmlBody: `<p>Hola ${safeName},</p><p>Se te ha creado acceso al sistema Patagonia con rol <strong>${safeRole}</strong>.</p><p>Ingresá con Google en: <a href="${safeUrl}">${safeUrl}</a></p>`,
                });
                invitationSent = true;
            }
            catch (error) {
                firebase_functions_1.logger.error("createSystemUser invitation email failed", { uid: userRecord.uid, error });
            }
        }
    }
    return { uid: userRecord.uid, invitationSent };
});
//# sourceMappingURL=createSystemUser.js.map