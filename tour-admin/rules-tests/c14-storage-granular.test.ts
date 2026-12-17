import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { SEED_STORAGE_PATHS } from "./helpers/seedBase";
import { deleteStorageFile, writeStorageFile } from "./helpers/storageActions";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const GUARDED_FILES = [
  { label: "guias/documentos", existingPath: SEED_STORAGE_PATHS.guideDocument, newPath: "guias/g1/documentos/nuevo.pdf" },
  { label: "configuracion", existingPath: SEED_STORAGE_PATHS.configFile, newPath: "configuracion/nuevo.png" },
] as const;

describe.each(GUARDED_FILES)("C14 - storage granular permissions on $label", ({ label, existingPath, newPath }) => {
  const getEnv = useSeededRulesEnvironment();

  it(`C14 updater1 (update without create/delete) cannot upload a new file to ${label}`, async () => {
    await assertFails(writeStorageFile(ctx(getEnv(), "updater1"), newPath));
  });

  it(`C14 updater1 (update without create/delete) cannot delete a file in ${label}`, async () => {
    await assertFails(deleteStorageFile(ctx(getEnv(), "updater1"), existingPath));
  });

  it(`C14 editor1 (tours.update only) cannot write to ${label}`, async () => {
    await assertFails(writeStorageFile(ctx(getEnv(), "editor1"), newPath));
    await assertFails(writeStorageFile(ctx(getEnv(), "editor1"), existingPath));
  });

  it(`C14 admin1 can upload and delete files in ${label}`, async () => {
    await assertSucceeds(writeStorageFile(ctx(getEnv(), "admin1"), newPath));
    await assertSucceeds(deleteStorageFile(ctx(getEnv(), "admin1"), existingPath));
  });
});
