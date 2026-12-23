import { logger } from "firebase-functions";
import { getAuth } from "firebase-admin/auth";

function readErrorCode(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return "";
  }
  return String((error as { code?: unknown }).code ?? "");
}

async function runIgnoringMissingUser(uid: string, operation: string, action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch (error) {
    if (readErrorCode(error) === "auth/user-not-found") {
      logger.info("Auth user not found; nothing to update", { uid, operation });
      return;
    }
    logger.error("Auth session operation failed", { uid, operation, error });
    throw error;
  }
}

export async function revokeUserSessions(uid: string): Promise<void> {
  await runIgnoringMissingUser(uid, "revokeRefreshTokens", () => getAuth().revokeRefreshTokens(uid));
}

export async function setAuthUserDisabled(uid: string, disabled: boolean): Promise<void> {
  await runIgnoringMissingUser(uid, "updateUser", () => getAuth().updateUser(uid, { disabled }));
}

export async function clearCustomClaims(uid: string): Promise<void> {
  await runIgnoringMissingUser(uid, "clearCustomClaims", () => getAuth().setCustomUserClaims(uid, null));
}

export async function setUserCustomClaims(uid: string, claims: Record<string, unknown>): Promise<void> {
  await runIgnoringMissingUser(uid, "setCustomUserClaims", () => getAuth().setCustomUserClaims(uid, claims));
}
