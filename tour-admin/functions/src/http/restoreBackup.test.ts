import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallableRequest } from "firebase-functions/v2/https";

const mocks = vi.hoisted(() => ({
  importDocuments: vi.fn(async () => ({ data: { name: "operations/restore-1" } })),
  restoreStorageObjects: vi.fn(async () => 3),
}));

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));
vi.mock("firebase-admin/storage", () => ({ getStorage: vi.fn() }));
vi.mock("googleapis", () => ({ google: {} }));

vi.mock("../shared/backupConfig", async () => {
  const actual = await vi.importActual<typeof import("../shared/backupConfig")>("../shared/backupConfig");
  return {
    ...actual,
    getFirestoreAdmin: async () => ({ projects: { databases: { importDocuments: mocks.importDocuments } } }),
    restoreStorageObjects: mocks.restoreStorageObjects,
    getBackupBucketName: () => "backup-bucket",
    getSourceStorageBucketName: () => "source-bucket",
    getDatabaseResourceName: () => "projects/test/databases/(default)",
  };
});

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { buildRestorableCollectionIds, RESTORE_EXCLUDED_COLLECTION_IDS } from "../shared/backupConfig";
import { restoreBackupHandler } from "./restoreBackup";

function buildRequest(uid: string, data: Record<string, unknown>): CallableRequest {
  return { auth: { uid, token: { email: `${uid}@example.com` } }, data } as unknown as CallableRequest;
}

function seedDatabase(): void {
  fakeAdminDb.reset({
    "usuarios_sistema/creator": { activo: true, rol: "creator" },
    "usuarios_sistema/restorer": { activo: true, rol: "restorer" },
    "roles/creator": { activo: true, permisos: { backup: { view: true, create: true } } },
    "roles/restorer": { activo: true, permisos: { backup: { view: true, update: true } } },
    "backups/b1": { status: "completed", firestoreExportPath: "gs://backup-bucket/backups/b1/firestore" },
    "backups/pending": { status: "pending", firestoreExportPath: "gs://backup-bucket/backups/pending/firestore" },
    "vagos/v1": { nombre: "Vago" },
    "roles/extra": { activo: true },
    "registro_links/l1": { activo: true },
  });
}

describe("restoreBackupHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedDatabase();
  });

  it("requires backup.update and rejects backup.create only", async () => {
    await expect(restoreBackupHandler(buildRequest("creator", { backupId: "b1", confirm: "RESTAURAR" }))).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(mocks.importDocuments).not.toHaveBeenCalled();
  });

  it("requires the explicit confirmation keyword", async () => {
    await expect(restoreBackupHandler(buildRequest("restorer", { backupId: "b1", confirm: "yes" }))).rejects.toMatchObject({
      code: "failed-precondition",
    });
  });

  it("validates backupId", async () => {
    for (const backupId of [undefined, "", "a/b", 5]) {
      await expect(
        restoreBackupHandler(buildRequest("restorer", { backupId, confirm: "RESTAURAR" })),
      ).rejects.toMatchObject({ code: "invalid-argument" });
    }
  });

  it("rejects backups that are not completed", async () => {
    await expect(
      restoreBackupHandler(buildRequest("restorer", { backupId: "pending", confirm: "RESTAURAR" })),
    ).rejects.toMatchObject({ code: "failed-precondition" });
  });

  it("imports only collections outside the exclusion list", async () => {
    const result = await restoreBackupHandler(buildRequest("restorer", { backupId: "b1", confirm: "RESTAURAR" }));
    expect(result).toEqual({ operationName: "operations/restore-1", storageFilesRestored: 3 });

    const request = (mocks.importDocuments.mock.calls[0] as unknown as [{ requestBody: { collectionIds: string[] } }])[0];
    const { collectionIds } = request.requestBody;
    expect(collectionIds).toContain("vagos");
    expect(collectionIds).toContain("tours");
    expect(collectionIds).toContain("inscripciones");
    for (const excluded of ["usuarios_sistema", "roles", "registro_links"]) {
      expect(collectionIds).not.toContain(excluded);
    }
  });

  it("returns a generic message when the import fails", async () => {
    mocks.importDocuments.mockRejectedValueOnce(new Error("403 PERMISSION_DENIED on service account x@y.iam"));
    await expect(
      restoreBackupHandler(buildRequest("restorer", { backupId: "b1", confirm: "RESTAURAR" })),
    ).rejects.toMatchObject({ code: "internal", message: "No fue posible restaurar la copia de seguridad." });
  });
});

describe("buildRestorableCollectionIds", () => {
  it("removes excluded collections coming from the live database and deduplicates", () => {
    const ids = buildRestorableCollectionIds(["vagos", "roles", "usuarios_sistema", "registro_links", "nueva"]);
    expect(ids).toContain("nueva");
    expect(ids.filter((id) => id === "vagos")).toHaveLength(1);
    RESTORE_EXCLUDED_COLLECTION_IDS.forEach((excluded) => expect(ids).not.toContain(excluded));
  });
});
