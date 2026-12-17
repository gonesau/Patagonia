import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const FINANCE_COLLECTIONS = [
  { collection: "pagos", existingId: "pago-tour1" },
  { collection: "devoluciones", existingId: "dev-tour1" },
] as const;

describe.each(FINANCE_COLLECTIONS)("C6 - $collection require financial permission", ({ collection, existingId }) => {
  const getEnv = useSeededRulesEnvironment();
  const newDocument = { tourId: "tour1", inscripcionId: "insc-tour1", monto: 10 };

  it(`C6 operador1 cannot create ${collection}`, async () => {
    const db = ctx(getEnv(), "operador1").firestore();
    await assertFails(db.doc(`${collection}/nuevo`).set(newDocument));
  });

  it(`C6 operador1 cannot update ${collection}`, async () => {
    const db = ctx(getEnv(), "operador1").firestore();
    await assertFails(db.doc(`${collection}/${existingId}`).update({ monto: 1 }));
  });

  it(`C6 operador1 cannot delete ${collection}`, async () => {
    const db = ctx(getEnv(), "operador1").firestore();
    await assertFails(db.doc(`${collection}/${existingId}`).delete());
  });

  it(`C6 editor1 (tours.update without verFinanzas) cannot create ${collection}`, async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertFails(db.doc(`${collection}/nuevo`).set(newDocument));
  });

  it(`C6 editor1 (tours.update without verFinanzas) cannot update ${collection}`, async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertFails(db.doc(`${collection}/${existingId}`).update({ monto: 1 }));
  });

  it(`C6 guia1 cannot create ${collection}`, async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc(`${collection}/nuevo`).set(newDocument));
  });

  it(`C6 contador1 can create ${collection}`, async () => {
    const db = ctx(getEnv(), "contador1").firestore();
    await assertSucceeds(db.doc(`${collection}/nuevo`).set(newDocument));
  });

  it(`C6 contador1 can update ${collection}`, async () => {
    const db = ctx(getEnv(), "contador1").firestore();
    await assertSucceeds(db.doc(`${collection}/${existingId}`).update({ monto: 1 }));
  });

  it(`C6 contador1 can read ${collection}`, async () => {
    const db = ctx(getEnv(), "contador1").firestore();
    await assertSucceeds(db.doc(`${collection}/${existingId}`).get());
  });

  it(`C6 operador1 cannot read ${collection}`, async () => {
    const db = ctx(getEnv(), "operador1").firestore();
    await assertFails(db.doc(`${collection}/${existingId}`).get());
  });
});

describe("C6 - financial fields of inscripciones", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C6 guia1 cannot read inscripciones with montoTotal/montoPagado of unassigned tour2", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("tours/tour2/inscripciones/insc-tour2").get());
  });
});
