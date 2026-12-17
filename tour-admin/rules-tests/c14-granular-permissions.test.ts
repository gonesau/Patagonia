import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const GUARDED_DOCUMENTS = [
  { label: "guias/g1/documentos", newPath: "guias/g1/documentos/nuevo", existingPath: "guias/g1/documentos/doc1" },
  { label: "categoriasCompra", newPath: "categoriasCompra/nueva", existingPath: "categoriasCompra/cat1" },
  { label: "configuracion", newPath: "configuracion/nueva", existingPath: "configuracion/general" },
] as const;

describe.each(GUARDED_DOCUMENTS)("C14 - granular permissions on $label", ({ label, newPath, existingPath }) => {
  const getEnv = useSeededRulesEnvironment();

  it(`C14 editor1 (tours.update only) cannot create ${label}`, async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertFails(db.doc(newPath).set({ nombre: "x" }));
  });

  it(`C14 editor1 (tours.update only) cannot delete ${label}`, async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertFails(db.doc(existingPath).delete());
  });

  it(`C14 updater1 (update without create/delete) cannot create ${label}`, async () => {
    const db = ctx(getEnv(), "updater1").firestore();
    await assertFails(db.doc(newPath).set({ nombre: "x" }));
  });

  it(`C14 updater1 (update without create/delete) cannot delete ${label}`, async () => {
    const db = ctx(getEnv(), "updater1").firestore();
    await assertFails(db.doc(existingPath).delete());
  });

  it(`C14 updater1 (update without create/delete) can update ${label}`, async () => {
    const db = ctx(getEnv(), "updater1").firestore();
    await assertSucceeds(db.doc(existingPath).update({ nombre: "editado" }));
  });

  it(`C14 admin1 can create and delete ${label}`, async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc(newPath).set({ nombre: "x" }));
    await assertSucceeds(db.doc(existingPath).delete());
  });
});

describe("C14 - notificaciones are append-only", () => {
  const getEnv = useSeededRulesEnvironment();
  const existingPath = "notificaciones/notif-tour1";

  it("C14 editor1 (tours.update) can create notificaciones", async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertSucceeds(db.collection("notificaciones").add({ tourId: "tour1", tipo: "aviso" }));
  });

  it("C14 editor1 (tours.update) cannot update notificaciones", async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertFails(db.doc(existingPath).update({ mensaje: "alterado" }));
  });

  it("C14 editor1 (tours.update) cannot delete notificaciones", async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertFails(db.doc(existingPath).delete());
  });

  it("C14 admin1 cannot update notificaciones", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc(existingPath).update({ mensaje: "alterado" }));
  });

  it("C14 admin1 cannot delete notificaciones", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc(existingPath).delete());
  });
});
