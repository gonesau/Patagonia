import { assertFails } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

describe("C13 - guides must not manage vagos or transporte", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C13 guia1 cannot create vagos", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("vagos/nuevo").set({ nombre: "Intruso" }));
  });

  it("C13 guia1 cannot update vagos", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("vagos/vago1").update({ nombre: "Modificado" }));
  });

  it("C13 guia1 cannot delete vagos", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("vagos/vago1").delete());
  });

  it("C13 guia1 cannot create transporte", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("transporte/nuevo").set({ nombre: "Camioneta" }));
  });

  it("C13 guia1 cannot update transporte", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("transporte/transp1").update({ capacidad: 99 }));
  });

  it("C13 guia1 cannot delete transporte", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("transporte/transp1").delete());
  });

  it("C13 guia1 cannot read transporte", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("transporte/transp1").get());
  });

  it("C13 guia1 cannot list the whole vagos collection", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.collection("vagos").get());
  });
});
