import { logger } from "firebase-functions";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { FieldPath } from "firebase-admin/firestore";
import { adminDb } from "../shared/firebaseAdmin";
import { revokeUserSessions } from "../shared/userSessions";

const USERS_PAGE_SIZE = 200;
const REVOCATION_CONCURRENCY = 10;

type RoleData = Record<string, unknown> | undefined;

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableSerialize(item)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function isRoleActive(data: RoleData): boolean {
  return data !== undefined && data.activo !== false;
}

export function hasRoleAccessChanged(before: RoleData, after: RoleData): boolean {
  if (!before) {
    return false;
  }
  if (!after) {
    return true;
  }
  if (isRoleActive(before) !== isRoleActive(after)) {
    return true;
  }
  return (
    stableSerialize(before.permisos) !== stableSerialize(after.permisos) ||
    Boolean(before.restringeToursAsignados) !== Boolean(after.restringeToursAsignados) ||
    Boolean(before.verFinanzas) !== Boolean(after.verFinanzas)
  );
}

async function revokeInChunks(userIds: string[]): Promise<void> {
  for (let index = 0; index < userIds.length; index += REVOCATION_CONCURRENCY) {
    const chunk = userIds.slice(index, index + REVOCATION_CONCURRENCY);
    await Promise.all(chunk.map(revokeUserSessions));
  }
}

export async function revokeSessionsForRole(roleId: string): Promise<number> {
  let revoked = 0;
  let lastId: string | null = null;

  for (;;) {
    let query = adminDb
      .collection("usuarios_sistema")
      .where("rol", "==", roleId)
      .orderBy(FieldPath.documentId())
      .limit(USERS_PAGE_SIZE);
    if (lastId) {
      query = query.startAfter(lastId);
    }
    const page = await query.get();
    if (page.empty) {
      return revoked;
    }
    await revokeInChunks(page.docs.map((doc) => doc.id));
    revoked += page.size;
    if (page.size < USERS_PAGE_SIZE) {
      return revoked;
    }
    lastId = page.docs[page.docs.length - 1].id;
  }
}

export async function handleRoleWrite(roleId: string, before: RoleData, after: RoleData): Promise<void> {
  if (!hasRoleAccessChanged(before, after)) {
    return;
  }
  const revoked = await revokeSessionsForRole(roleId);
  logger.info("Sesiones revocadas por cambio de rol", { roleId, revoked });
}

export const onRolWrite = onDocumentWritten("roles/{roleId}", async (event) => {
  await handleRoleWrite(event.params.roleId, event.data?.before.data(), event.data?.after.data());
});
