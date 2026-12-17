import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, expect, it } from "vitest";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

describe("C1 - tour scope for guides", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C1 guia1 can read own tour tours/tour1", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertSucceeds(db.doc("tours/tour1").get());
  });

  it("C1 guia1 cannot read unassigned tour tours/tour2", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("tours/tour2").get());
  });

  it("C1 guia1 cannot read inscripciones of assigned tour1 directly (C6: served by callable without finances)", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.collection("tours/tour1/inscripciones").get());
  });

  it("C1 guia1 cannot read inscripciones of unassigned tour2 (collection)", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.collection("tours/tour2/inscripciones").get());
  });

  it("C1 guia1 cannot read an inscripcion document of unassigned tour2", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("tours/tour2/inscripciones/insc-tour2").get());
  });

  it("C1 guia1 can read notificaciones of assigned tour1", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertSucceeds(db.doc("notificaciones/notif-tour1").get());
  });

  it("C1 guia1 cannot read notificaciones of unassigned tour2", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("notificaciones/notif-tour2").get());
  });

  it("C1 guia1 cannot list tours without tour filter", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.collection("tours").get());
  });

  it("C1 guia1 can query only own tours by guiaId", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    const snapshot = await assertSucceeds(db.collection("tours").where("guiaId", "==", "g1").get());
    expect(snapshot.docs.map((document) => document.id)).toEqual(["tour1"]);
  });

  it.each(["operador1", "admin1"])("C1 %s can read every tour and its notificaciones", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertSucceeds(db.doc("tours/tour1").get());
    await assertSucceeds(db.doc("tours/tour2").get());
    await assertSucceeds(db.doc("notificaciones/notif-tour2").get());
  });

  it("C1 admin1 (verFinanzas) can read the inscripciones of every tour", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.collection("tours/tour1/inscripciones").get());
    await assertSucceeds(db.collection("tours/tour2/inscripciones").get());
  });
});
