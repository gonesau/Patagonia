import { randomBytes } from "node:crypto";
import { logger } from "firebase-functions";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { FieldValue } from "firebase-admin/firestore";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { assertActiveUserWithPermission, loadRoleRecord, type AuthorizedCaller } from "../shared/authorization";
import { readPayload } from "../shared/callableInput";
import { roleHasPermission, type PermissionAction, type PermissionResource } from "../shared/defaultRoles";
import { adminDb } from "../shared/firebaseAdmin";
import { sanitizeHtmlText } from "../shared/htmlEscape";
import { sendEmail } from "../shared/emailService";
import { assertCallerIsAdmin, assertRoleWithinCallerGrant, isAdminRoleId } from "../shared/roleGrant";

export { sanitizeHtmlText };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 200;
const MAX_ID_LENGTH = 128;
const TEMPORARY_PASSWORD_BYTES = 24;
const GENERIC_CREATE_ERROR = "No fue posible crear el usuario.";

interface CreateUserInput {
  email: string;
  nombre: string;
  roleId: string;
  guiaId: string | null;
  sendInvitation: boolean;
}

interface ResolvedAuthUser {
  userRecord: UserRecord;
  isNewAuthUser: boolean;
  isReactivation: boolean;
}

export function isAuthUserNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "auth/user-not-found"
  );
}

function readAuthErrorCode(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return "";
  }
  return String((error as { code?: unknown }).code ?? "");
}

function mapAuthError(error: unknown): HttpsError {
  if (error instanceof HttpsError) {
    return error;
  }
  const code = readAuthErrorCode(error);
  if (code === "auth/invalid-email") {
    return new HttpsError("invalid-argument", "El correo no es válido.");
  }
  logger.error("createSystemUser auth error", { code, error });
  return new HttpsError("internal", GENERIC_CREATE_ERROR);
}

function generateTemporaryPassword(): string {
  return `${randomBytes(TEMPORARY_PASSWORD_BYTES).toString("base64url")}Aa1!`;
}

function hasPermission(caller: AuthorizedCaller, resource: PermissionResource, action: PermissionAction): boolean {
  return roleHasPermission(caller.role, resource, action);
}

function readOptionalGuiaId(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length === 0 || value.length > MAX_ID_LENGTH || value.includes("/")) {
    throw new HttpsError("invalid-argument", "guiaId es inválido.");
  }
  return value.trim();
}

function parseInput(data: unknown): CreateUserInput {
  const payload = readPayload(data);
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim() : "";
  const roleId = typeof payload.rol === "string" ? payload.rol.trim() : "";
  const isRoleIdValid = roleId.length > 0 && roleId.length <= MAX_ID_LENGTH && !roleId.includes("/");
  const isNameValid = nombre.length > 0 && nombre.length <= MAX_NAME_LENGTH;
  if (!EMAIL_PATTERN.test(email) || !isNameValid || !isRoleIdValid) {
    throw new HttpsError("invalid-argument", "email, nombre y rol son obligatorios.");
  }
  return {
    email,
    nombre,
    roleId,
    guiaId: readOptionalGuiaId(payload.guiaId),
    sendInvitation: payload.sendInvitation === true,
  };
}

function assertCanAssignRoles(caller: AuthorizedCaller): void {
  if (hasPermission(caller, "roles", "update")) {
    return;
  }
  logger.warn("createSystemUser denied: caller cannot assign roles", { uid: caller.uid });
  throw new HttpsError("permission-denied", "No tienes permisos para realizar esta acción.");
}

async function assertAssignableRole(caller: AuthorizedCaller, roleId: string): Promise<{ requiresGuide: boolean }> {
  const targetRole = await loadRoleRecord(roleId);
  if (!targetRole || !targetRole.activo) {
    throw new HttpsError("invalid-argument", "El rol indicado no es válido.");
  }
  try {
    assertRoleWithinCallerGrant(caller, targetRole);
  } catch (error) {
    logger.warn("createSystemUser denied: target role exceeds caller grant", { uid: caller.uid, roleId });
    throw error;
  }
  return { requiresGuide: targetRole.restringeToursAsignados };
}

function assertCallerMayModifyProfile(caller: AuthorizedCaller, profile: Record<string, unknown>): void {
  if (!isAdminRoleId(String(profile.rol ?? ""))) {
    return;
  }
  assertCallerIsAdmin(caller);
}

async function assertGuideReference(guiaId: string | null, requiresGuide: boolean): Promise<void> {
  if (!guiaId) {
    if (requiresGuide) {
      throw new HttpsError("invalid-argument", "El rol indicado requiere un guía asociado.");
    }
    return;
  }
  const guideSnap = await adminDb.collection("guias").doc(guiaId).get();
  if (!guideSnap.exists) {
    throw new HttpsError("invalid-argument", "El guía indicado no existe.");
  }
}

async function findAuthUserByEmail(email: string): Promise<UserRecord | null> {
  try {
    return await getAuth().getUserByEmail(email);
  } catch (error) {
    if (isAuthUserNotFound(error)) {
      return null;
    }
    throw mapAuthError(error);
  }
}

async function reactivateAuthUser(existingUser: UserRecord, caller: AuthorizedCaller): Promise<UserRecord> {
  if (!hasPermission(caller, "usuarios", "update")) {
    logger.warn("createSystemUser denied: reactivation requires usuarios.update", { uid: caller.uid });
    throw new HttpsError("permission-denied", "No tienes permisos para realizar esta acción.");
  }
  const refreshed = await getAuth().updateUser(existingUser.uid, {
    disabled: false,
    password: generateTemporaryPassword(),
  });
  await getAuth().revokeRefreshTokens(existingUser.uid);
  logger.info("createSystemUser reactivated auth user", { uid: existingUser.uid, by: caller.uid });
  return refreshed;
}

async function resolveExistingAuthUser(existingUser: UserRecord, caller: AuthorizedCaller): Promise<ResolvedAuthUser> {
  const profileSnap = await adminDb.collection("usuarios_sistema").doc(existingUser.uid).get();
  if (!profileSnap.exists) {
    logger.warn("createSystemUser rejected: auth account exists without system profile", {
      uid: existingUser.uid,
      by: caller.uid,
    });
    throw new HttpsError("failed-precondition", GENERIC_CREATE_ERROR);
  }
  const profile = profileSnap.data() ?? {};
  if (profile.activo === true) {
    throw new HttpsError("already-exists", "Ya existe un usuario del sistema activo con ese correo.");
  }
  if (profile.eliminadoDefinitivamente === true) {
    logger.warn("createSystemUser rejected: permanently deleted user", { uid: existingUser.uid, by: caller.uid });
    throw new HttpsError("failed-precondition", GENERIC_CREATE_ERROR);
  }
  assertCallerMayModifyProfile(caller, profile);
  const userRecord = await reactivateAuthUser(existingUser, caller);
  return { userRecord, isNewAuthUser: false, isReactivation: true };
}

async function createAuthUser(input: CreateUserInput): Promise<ResolvedAuthUser> {
  const userRecord = await getAuth().createUser({
    email: input.email,
    displayName: input.nombre,
    password: generateTemporaryPassword(),
    emailVerified: false,
  });
  logger.info("createSystemUser created auth user", { uid: userRecord.uid });
  return { userRecord, isNewAuthUser: true, isReactivation: false };
}

async function resolveAuthUser(input: CreateUserInput, caller: AuthorizedCaller): Promise<ResolvedAuthUser> {
  try {
    const existingUser = await findAuthUserByEmail(input.email);
    if (existingUser) {
      return await resolveExistingAuthUser(existingUser, caller);
    }
    return await createAuthUser(input);
  } catch (error) {
    throw mapAuthError(error);
  }
}

async function writeProfile(uid: string, input: CreateUserInput, isReactivation: boolean): Promise<void> {
  await adminDb
    .collection("usuarios_sistema")
    .doc(uid)
    .set(
      {
        email: input.email,
        nombre: input.nombre,
        rol: input.roleId,
        guiaId: input.guiaId,
        activo: true,
        invitacionPendiente: input.sendInvitation,
        eliminadoDefinitivamente: false,
        actualizadoEn: FieldValue.serverTimestamp(),
        ...(isReactivation ? {} : { creadoEn: FieldValue.serverTimestamp() }),
      },
      { merge: true },
    );
}

async function discardNewAuthUser(uid: string): Promise<void> {
  try {
    await getAuth().deleteUser(uid);
  } catch (error) {
    logger.error("createSystemUser could not roll back auth user", { uid, error });
  }
}

async function persistProfile(resolved: ResolvedAuthUser, input: CreateUserInput): Promise<void> {
  try {
    await writeProfile(resolved.userRecord.uid, input, resolved.isReactivation);
  } catch (error) {
    logger.error("createSystemUser profile write failed", { uid: resolved.userRecord.uid, error });
    if (resolved.isNewAuthUser) {
      await discardNewAuthUser(resolved.userRecord.uid);
    }
    throw new HttpsError("internal", GENERIC_CREATE_ERROR);
  }
}

async function sendInvitationEmail(uid: string, input: CreateUserInput): Promise<boolean> {
  const inviteUrl = process.env.APP_INVITE_URL?.trim();
  if (!inviteUrl) {
    logger.warn("createSystemUser missing APP_INVITE_URL; user created without invitation email", { uid });
    return false;
  }
  try {
    const safeName = sanitizeHtmlText(input.nombre);
    const safeRole = sanitizeHtmlText(input.roleId);
    const safeUrl = sanitizeHtmlText(inviteUrl);
    await sendEmail({
      to: input.email,
      subject: "Invitación de acceso a Patagonia",
      htmlBody: `<p>Hola ${safeName},</p><p>Se te ha creado acceso al sistema Patagonia con rol <strong>${safeRole}</strong>.</p><p>Ingresá con Google en: <a href="${safeUrl}">${safeUrl}</a></p>`,
    });
    return true;
  } catch (error) {
    logger.error("createSystemUser invitation email failed", { uid, error });
    return false;
  }
}

export async function createSystemUserHandler(
  request: CallableRequest,
): Promise<{ uid: string; invitationSent: boolean }> {
  const caller = await assertActiveUserWithPermission(request, "usuarios", "create");
  assertCanAssignRoles(caller);
  const input = parseInput(request.data);

  const { requiresGuide } = await assertAssignableRole(caller, input.roleId);
  await assertGuideReference(input.guiaId, requiresGuide);

  const resolved = await resolveAuthUser(input, caller);
  await persistProfile(resolved, input);
  logger.info("createSystemUser ok", {
    uid: resolved.userRecord.uid,
    roleId: input.roleId,
    by: caller.uid,
    isReactivation: resolved.isReactivation,
  });

  const invitationSent = input.sendInvitation
    ? await sendInvitationEmail(resolved.userRecord.uid, input)
    : false;
  return { uid: resolved.userRecord.uid, invitationSent };
}

export const createSystemUser = onCall(createSystemUserHandler);
