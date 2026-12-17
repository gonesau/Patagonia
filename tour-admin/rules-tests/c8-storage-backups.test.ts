import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { SEED_STORAGE_PATHS } from "./helpers/seedBase";
import { deleteStorageFile, readStorageFile, writeStorageFile } from "./helpers/storageActions";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const BACKUP_PATH = SEED_STORAGE_PATHS.backup;
const NEW_BACKUP_PATH = "backups/b2/nuevo.json";

describe("C8 - storage backups are server-written only", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C8 backupViewer1 (backup.view) can read backups", async () => {
    await assertSucceeds(readStorageFile(ctx(getEnv(), "backupViewer1"), BACKUP_PATH));
  });

  it("C8 backup1 (backup.create) can read backups", async () => {
    await assertSucceeds(readStorageFile(ctx(getEnv(), "backup1"), BACKUP_PATH));
  });

  it("C8 guia1 cannot read backups", async () => {
    await assertFails(readStorageFile(ctx(getEnv(), "guia1"), BACKUP_PATH));
  });

  it("C8 backup1 (backup.create) cannot overwrite an existing backup", async () => {
    await assertFails(writeStorageFile(ctx(getEnv(), "backup1"), BACKUP_PATH));
  });

  it("C8 backup1 (backup.create) cannot upload a new backup object", async () => {
    await assertFails(writeStorageFile(ctx(getEnv(), "backup1"), NEW_BACKUP_PATH));
  });

  it("C8 backup1 (backup.create) cannot delete a backup", async () => {
    await assertFails(deleteStorageFile(ctx(getEnv(), "backup1"), BACKUP_PATH));
  });

  it("C8 admin1 cannot write backups from the client", async () => {
    await assertFails(writeStorageFile(ctx(getEnv(), "admin1"), NEW_BACKUP_PATH));
  });

  it("C8 admin1 cannot delete backups from the client", async () => {
    await assertFails(deleteStorageFile(ctx(getEnv(), "admin1"), BACKUP_PATH));
  });
});
