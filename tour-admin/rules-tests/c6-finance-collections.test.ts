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

  it.each(["guia1", "operador1", "editor1"])(
    "C6 %s (no verFinanzas) cannot read inscripciones directly",
    async (uid) => {
      const db = ctx(getEnv(), uid).firestore();
      await assertFails(db.collection("tours/tour1/inscripciones").get());
      await assertFails(db.doc("tours/tour1/inscripciones/insc-tour1").get());
    },
  );

  it("C6 guia1 can still read the assigned tour document and its notificaciones", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertSucceeds(db.doc("tours/tour1").get());
    await assertSucceeds(db.doc("notificaciones/notif-tour1").get());
  });

  it.each(["contador1", "admin1"])("C6 %s (verFinanzas) can read inscripciones directly", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertSucceeds(db.collection("tours/tour1/inscripciones").get());
    await assertSucceeds(db.doc("tours/tour1/inscripciones/insc-tour1").get());
  });

  it("C6 editor1 (no verFinanzas) can still cancel an inscripcion without reading it", async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertSucceeds(db.doc("tours/tour1/inscripciones/insc-tour1").update({ estado: "cancelado" }));
  });

  it("C6 editor1 (no verFinanzas) cannot alter financial fields of an inscripcion", async () => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertFails(db.doc("tours/tour1/inscripciones/insc-tour1").update({ montoTotal: 1 }));
  });

  it("C6 guia1 cannot read inscripciones with montoTotal/montoPagado of unassigned tour2", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("tours/tour2/inscripciones/insc-tour2").get());
  });
});
