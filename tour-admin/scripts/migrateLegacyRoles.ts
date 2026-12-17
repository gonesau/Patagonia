/**
 * Detects usuarios_sistema documents whose `rol` has no matching roles/{rol} document
 * (legacy users that relied on the rules fallback) and, with --apply, creates the
 * missing default roles without overwriting existing ones.
 *
 * Usage (dry-run by default, needs Application Default Credentials):
 *   npx tsx scripts/migrateLegacyRoles.ts [--project <projectId>]
 *   npx tsx scripts/migrateLegacyRoles.ts --apply [--project <projectId>]
 */
import { createRequire } from "node:module";
import { DEFAULT_ROLE_RECORDS } from "../functions/src/shared/defaultRoles.ts";
import type { RoleRecord } from "../functions/src/shared/defaultRoles.ts";

interface DocumentSnapshotLike {
  id: string;
  data(): Record<string, unknown> | undefined;
}

interface DocumentReferenceLike {
  create(data: Record<string, unknown>): Promise<unknown>;
}

interface CollectionReferenceLike {
  get(): Promise<{ docs: DocumentSnapshotLike[] }>;
  doc(id: string): DocumentReferenceLike;
  add(data: Record<string, unknown>): Promise<unknown>;
}

interface FirestoreLike {
  collection(name: string): CollectionReferenceLike;
}

interface FirebaseAdminLike {
  apps: unknown[];
  initializeApp(options?: { projectId?: string }): unknown;
  firestore: {
    (): FirestoreLike;
    FieldValue: { serverTimestamp(): unknown };
  };
}

interface CliOptions {
  isApplyMode: boolean;
  projectId?: string;
}

interface SystemUser {
  uid: string;
  roleId: string | null;
}

const SCRIPT_ACTOR = "script:migrateLegacyRoles";

const requireModule = createRequire(import.meta.url);

function loadFirebaseAdmin(): FirebaseAdminLike {
  // firebase-admin is only installed in the functions workspace; reuse it as the other migrations do.
  return requireModule("../functions/node_modules/firebase-admin") as FirebaseAdminLike;
}

function parseCliOptions(args: string[]): CliOptions {
  const projectFlagIndex = args.indexOf("--project");
  const projectId = projectFlagIndex >= 0 ? args[projectFlagIndex + 1] : undefined;
  if (projectFlagIndex >= 0 && !projectId) {
    throw new Error("--project requires a project id");
  }
  return { isApplyMode: args.includes("--apply"), projectId };
}

function initializeFirestore(admin: FirebaseAdminLike, projectId?: string): FirestoreLike {
  if (admin.apps.length === 0) {
    admin.initializeApp(projectId ? { projectId } : undefined);
  }
  return admin.firestore();
}

async function loadSystemUsers(db: FirestoreLike): Promise<SystemUser[]> {
  const snapshot = await db.collection("usuarios_sistema").get();
  return snapshot.docs.map((document) => {
    const role = document.data()?.rol;
    return { uid: document.id, roleId: typeof role === "string" && role.length > 0 ? role : null };
  });
}

async function loadExistingRoleIds(db: FirestoreLike): Promise<Set<string>> {
  const snapshot = await db.collection("roles").get();
  return new Set(snapshot.docs.map((document) => document.id));
}

function findUsersWithoutRoleDocument(users: SystemUser[], existingRoleIds: Set<string>): SystemUser[] {
  return users.filter((user) => user.roleId === null || !existingRoleIds.has(user.roleId));
}

function findMissingDefaultRoles(existingRoleIds: Set<string>): RoleRecord[] {
  return DEFAULT_ROLE_RECORDS.filter((role) => !existingRoleIds.has(role.id));
}

function describeUser(user: SystemUser): string {
  return `  - ${user.uid} (rol: ${user.roleId ?? "<empty>"})`;
}

function logUsersWithoutRole(title: string, users: SystemUser[]): void {
  console.log(`${title}: ${users.length}`);
  users.forEach((user) => console.log(describeUser(user)));
}

async function createMissingRoles(
  db: FirestoreLike,
  admin: FirebaseAdminLike,
  missingRoles: RoleRecord[],
): Promise<void> {
  const serverTimestamp = admin.firestore.FieldValue.serverTimestamp();
  for (const role of missingRoles) {
    await db
      .collection("roles")
      .doc(role.id)
      .create({ ...role, creadoEn: serverTimestamp, actualizadoEn: serverTimestamp });
    console.log(`  created roles/${role.id}`);
  }
}

async function writeSeedAudit(
  db: FirestoreLike,
  admin: FirebaseAdminLike,
  createdRoleIds: string[],
): Promise<void> {
  await db.collection("auditoria").add({
    usuarioId: SCRIPT_ACTOR,
    accion: "role.seed",
    entidad: "roles",
    entidadId: "defaults",
    detalle: { created: createdRoleIds.length, updated: 0, roleIds: createdRoleIds },
    creadoEn: admin.firestore.FieldValue.serverTimestamp(),
  });
}

async function applyMigration(
  db: FirestoreLike,
  admin: FirebaseAdminLike,
  missingRoles: RoleRecord[],
): Promise<void> {
  if (missingRoles.length === 0) {
    console.log("No default roles are missing; nothing to create.");
    return;
  }
  console.log(`Creating ${missingRoles.length} missing default role(s):`);
  await createMissingRoles(db, admin, missingRoles);
  await writeSeedAudit(
    db,
    admin,
    missingRoles.map((role) => role.id),
  );
}

async function reportRemainingUsers(db: FirestoreLike): Promise<void> {
  const [users, roleIds] = await Promise.all([loadSystemUsers(db), loadExistingRoleIds(db)]);
  const stillMissing = findUsersWithoutRoleDocument(users, roleIds);
  logUsersWithoutRole("Users whose role still has no document after migration", stillMissing);
  if (stillMissing.length > 0) {
    console.log("These users need a manual role assignment or a custom role document.");
    process.exitCode = 1;
  }
}

async function run(): Promise<void> {
  const options = parseCliOptions(process.argv.slice(2));
  const admin = loadFirebaseAdmin();
  const db = initializeFirestore(admin, options.projectId);

  console.log(options.isApplyMode ? "Mode: APPLY (writes enabled)" : "Mode: DRY-RUN (no writes)");

  const [users, existingRoleIds] = await Promise.all([loadSystemUsers(db), loadExistingRoleIds(db)]);
  console.log(`Loaded ${users.length} user(s) and ${existingRoleIds.size} role document(s).`);

  const affectedUsers = findUsersWithoutRoleDocument(users, existingRoleIds);
  logUsersWithoutRole("Users whose role has no roles/{rol} document", affectedUsers);

  const missingRoles = findMissingDefaultRoles(existingRoleIds);
  console.log(`Default roles missing in roles/: ${missingRoles.map((role) => role.id).join(", ") || "none"}`);

  if (!options.isApplyMode) {
    console.log("Dry-run finished. Re-run with --apply to create the missing default roles.");
    return;
  }

  await applyMigration(db, admin, missingRoles);
  await reportRemainingUsers(db);
}

run().catch((error: unknown) => {
  console.error("migrateLegacyRoles failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
