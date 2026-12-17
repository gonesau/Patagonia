import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const VAGO_HISTORY_FILTER = ["vagoId", "==", "vago1"] as const;

describe("C6 - collectionGroup('inscripciones') is limited to unrestricted roles with finance access", () => {
  const getEnv = useSeededRulesEnvironment();

  it.each(["admin1", "contador1"])("C6 %s can query the vago history across tours", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    const snapshot = await assertSucceeds(db.collectionGroup("inscripciones").where(...VAGO_HISTORY_FILTER).get());
    if (snapshot.size !== 2) {
      throw new Error(`Expected 2 inscripciones across tours, received ${snapshot.size}`);
    }
  });

  it.each([
    "guia1",
    "guia2",
    "operador1",
    "editor1",
    "guiaLegado1",
    "lectorAdmin1",
    "guiaFinanzas1",
  ])("C6 %s cannot query the vago history across tours", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.collectionGroup("inscripciones").where(...VAGO_HISTORY_FILTER).get());
  });

  it.each(["guia1", "operador1", "guiaFinanzas1"])(
    "C6 %s cannot run an unfiltered collectionGroup query either",
    async (uid) => {
      const db = ctx(getEnv(), uid).firestore();
      await assertFails(db.collectionGroup("inscripciones").get());
    },
  );

  it("C6 an unauthenticated visitor cannot query the vago history", async () => {
    const db = getEnv().unauthenticatedContext().firestore();
    await assertFails(db.collectionGroup("inscripciones").where(...VAGO_HISTORY_FILTER).get());
  });

  it("C6 inactivo1 and rolDesactivado1 cannot query the vago history", async () => {
    await assertFails(
      ctx(getEnv(), "inactivo1").firestore().collectionGroup("inscripciones").where(...VAGO_HISTORY_FILTER).get(),
    );
    await assertFails(
      ctx(getEnv(), "rolDesactivado1").firestore().collectionGroup("inscripciones").where(...VAGO_HISTORY_FILTER).get(),
    );
  });
});

describe("C6 - the collectionGroup rule does not widen the per-tour inscripciones rule", () => {
  const getEnv = useSeededRulesEnvironment();

  it.each(["guia1", "operador1", "editor1"])("C6 %s still cannot read tour inscripciones directly", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.collection("tours/tour1/inscripciones").get());
    await assertFails(db.doc("tours/tour1/inscripciones/insc-tour1").get());
  });

  it("C6 guiaFinanzas1 (restricted role with finance) reads only the assigned tour directly", async () => {
    const db = ctx(getEnv(), "guiaFinanzas1").firestore();
    await assertSucceeds(db.collection("tours/tour1/inscripciones").get());
    await assertFails(db.collection("tours/tour2/inscripciones").get());
  });

  it("C6 the collectionGroup rule grants no write access", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("vagos/vago1/inscripciones/falsa").set({ vagoId: "vago1" }));
  });
});
