import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { deleteRoleDocuments } from "./helpers/seedBase";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const READABLE_PATHS = [
  "tours/tour1",
  "guias/g1",
  "roles/admin",
  "tiposVehiculo/tv1",
  "metodosPago/mp1",
  "terrenos/ter1",
  "categoriasCompra/cat1",
  "configuracion_pagos/general",
];

const DEACTIVATED_UIDS = ["inactivo1", "rolDesactivado1"];

describe("C4/C7 - deactivated users and roles", () => {
  const getEnv = useSeededRulesEnvironment();

  describe.each(DEACTIVATED_UIDS)("%s", (uid) => {
    it.each(READABLE_PATHS)(`C4 ${uid} cannot read %s`, async (path) => {
      const db = ctx(getEnv(), uid).firestore();
      await assertFails(db.doc(path).get());
    });

    it(`C4 ${uid} cannot list tours`, async () => {
      const db = ctx(getEnv(), uid).firestore();
      await assertFails(db.collection("tours").get());
    });
  });

  it("C4 active admin1 can read the same paths (harness control)", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    for (const path of READABLE_PATHS) {
      await assertSucceeds(db.doc(path).get());
    }
  });
});

describe("C4/C7 - legacy users without a role document", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C4 sinRol1 (legacy guia without roles/guia) cannot read its assigned tour", async () => {
    await deleteRoleDocuments(getEnv(), ["guia"]);
    const db = ctx(getEnv(), "sinRol1").firestore();
    await assertFails(db.doc("tours/tour1").get());
  });

  it("C4 sinRol1 (legacy guia without roles/guia) cannot read inscripciones of its tour", async () => {
    await deleteRoleDocuments(getEnv(), ["guia"]);
    const db = ctx(getEnv(), "sinRol1").firestore();
    await assertFails(db.collection("tours/tour1/inscripciones").get());
  });

  it("C4 sinRol1 (legacy guia without roles/guia) cannot read transporte", async () => {
    await deleteRoleDocuments(getEnv(), ["guia"]);
    const db = ctx(getEnv(), "sinRol1").firestore();
    await assertFails(db.doc("transporte/transp1").get());
  });

  it("C4 admin1 without roles/admin (legacy admin) cannot read tours", async () => {
    await deleteRoleDocuments(getEnv(), ["admin"]);
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("tours/tour1").get());
  });

  it("C4 admin1 without roles/admin (legacy admin) cannot write pagos", async () => {
    await deleteRoleDocuments(getEnv(), ["admin"]);
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("pagos/pago-legacy").set({ tourId: "tour1", monto: 1 }));
  });

  it("C4 operador1 without roles/operador (legacy operador) cannot read tours", async () => {
    await deleteRoleDocuments(getEnv(), ["operador"]);
    const db = ctx(getEnv(), "operador1").firestore();
    await assertFails(db.doc("tours/tour1").get());
  });
});
