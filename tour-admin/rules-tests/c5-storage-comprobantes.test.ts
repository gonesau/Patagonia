import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { SEED_STORAGE_PATHS } from "./helpers/seedBase";
import { deleteStorageFile, readStorageFile, writeStorageFile } from "./helpers/storageActions";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const RECEIPT_PATH = SEED_STORAGE_PATHS.receipt;
const NEW_RECEIPT_PATH = "comprobantes/tour2/nuevo.pdf";

describe("C5 - storage comprobantes require financial access", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C5 contador1 can read comprobantes/tour2/recibo.pdf", async () => {
    await assertSucceeds(readStorageFile(ctx(getEnv(), "contador1"), RECEIPT_PATH));
  });

  it("C5 admin1 can read comprobantes/tour2/recibo.pdf", async () => {
    await assertSucceeds(readStorageFile(ctx(getEnv(), "admin1"), RECEIPT_PATH));
  });

  it("C5 guia1 cannot read comprobantes/tour2/recibo.pdf", async () => {
    await assertFails(readStorageFile(ctx(getEnv(), "guia1"), RECEIPT_PATH));
  });

  it("C5 operador1 cannot read comprobantes/tour2/recibo.pdf", async () => {
    await assertFails(readStorageFile(ctx(getEnv(), "operador1"), RECEIPT_PATH));
  });

  it("C5 editor1 (tours.update without verFinanzas) cannot read comprobantes", async () => {
    await assertFails(readStorageFile(ctx(getEnv(), "editor1"), RECEIPT_PATH));
  });

  it("C5 editor1 (tours.update without verFinanzas) cannot upload comprobantes", async () => {
    await assertFails(writeStorageFile(ctx(getEnv(), "editor1"), NEW_RECEIPT_PATH));
  });

  it("C5 editor1 (tours.update without verFinanzas) cannot overwrite comprobantes", async () => {
    await assertFails(writeStorageFile(ctx(getEnv(), "editor1"), RECEIPT_PATH));
  });

  it("C5 editor1 (tours.update without verFinanzas) cannot delete comprobantes", async () => {
    await assertFails(deleteStorageFile(ctx(getEnv(), "editor1"), RECEIPT_PATH));
  });

  it("C5 contador1 can upload comprobantes", async () => {
    await assertSucceeds(writeStorageFile(ctx(getEnv(), "contador1"), NEW_RECEIPT_PATH));
  });

  it("C5 unauthenticated client cannot read comprobantes", async () => {
    await assertFails(readStorageFile(getEnv().unauthenticatedContext(), RECEIPT_PATH));
  });
});
