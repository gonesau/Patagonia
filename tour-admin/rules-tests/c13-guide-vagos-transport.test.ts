import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, expect, it } from "vitest";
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

  it("C13 guiaLegado1 (restricted role still holding vagos write permissions) cannot create vagos", async () => {
    const db = ctx(getEnv(), "guiaLegado1").firestore();
    await assertFails(db.doc("vagos/nuevo").set({ nombre: "Intruso" }));
  });

  it("C13 guiaLegado1 (restricted role still holding vagos write permissions) cannot update vagos", async () => {
    const db = ctx(getEnv(), "guiaLegado1").firestore();
    await assertFails(db.doc("vagos/vago1").update({ nombre: "Modificado" }));
  });

  it("C13 guiaLegado1 (restricted role still holding vagos write permissions) cannot delete vagos", async () => {
    const db = ctx(getEnv(), "guiaLegado1").firestore();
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

  it("C13 operador1 cannot read transporte without an explicit transporte.view", async () => {
    const db = ctx(getEnv(), "operador1").firestore();
    await assertFails(db.doc("transporte/transp1").get());
  });

  it("C13 lectorAdmin1 (administracion.view only) cannot read transporte", async () => {
    const db = ctx(getEnv(), "lectorAdmin1").firestore();
    await assertFails(db.doc("transporte/transp1").get());
  });

  it("C13 guiaTransporte1 (restricted role with explicit transporte.view) cannot read transporte globally", async () => {
    const db = ctx(getEnv(), "guiaTransporte1").firestore();
    await assertFails(db.doc("transporte/transp1").get());
    await assertFails(db.collection("transporte").limit(10).get());
  });

  it("C13 guiaTransporte1 (transporte.view only) cannot update transporte", async () => {
    const db = ctx(getEnv(), "guiaTransporte1").firestore();
    await assertFails(db.doc("transporte/transp1").update({ capacidad: 99 }));
  });

  it("C13 guiaLegado1 (restricted role holding every transporte permission) can neither read nor write transporte", async () => {
    const db = ctx(getEnv(), "guiaLegado1").firestore();
    await assertFails(db.doc("transporte/transp1").get());
    await assertFails(db.doc("transporte/nuevo").set({ nombre: "Camioneta" }));
    await assertFails(db.doc("transporte/transp1").update({ capacidad: 99 }));
    await assertFails(db.doc("transporte/transp1").delete());
  });

  it("C13 lectorTransporte1 (unrestricted role with explicit transporte.view) can read but not write transporte", async () => {
    const db = ctx(getEnv(), "lectorTransporte1").firestore();
    await assertSucceeds(db.doc("transporte/transp1").get());
    await assertFails(db.doc("transporte/transp1").update({ capacidad: 99 }));
    await assertFails(db.doc("transporte/nuevo").set({ nombre: "Camioneta" }));
    await assertFails(db.doc("transporte/transp1").delete());
  });

  it("C13 admin1 can read and update transporte", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc("transporte/transp1").get());
    await assertSucceeds(db.doc("transporte/transp1").update({ capacidad: 20 }));
  });
});

describe("C13 - guides only read vagos enrolled in their assigned tours", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C13 guia1 cannot list the whole vagos collection", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.collection("vagos").get());
  });

  it("C13 guia1 cannot list vagos with an unrelated filter", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.collection("vagos").where("activo", "==", true).limit(20).get());
  });

  it("C13 guia1 can query vagos with array-contains on its own guiaId", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    const snapshot = await assertSucceeds(
      db.collection("vagos").where("guiaIdsConAcceso", "array-contains", "g1").limit(20).get(),
    );
    expect(snapshot.docs.map((document) => document.id)).toEqual(["vago1"]);
  });

  it("C13 guia1 can combine array-contains with the active filter", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    const snapshot = await assertSucceeds(
      db
        .collection("vagos")
        .where("guiaIdsConAcceso", "array-contains", "g1")
        .where("activo", "==", true)
        .limit(20)
        .get(),
    );
    expect(snapshot.docs.map((document) => document.id)).toEqual(["vago1"]);
  });

  it("C13 guia1 cannot query vagos with the guiaId of another guide", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.collection("vagos").where("guiaIdsConAcceso", "array-contains", "g2").limit(20).get());
  });

  it("C13 guia1 can read vago1 enrolled in its tour", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertSucceeds(db.doc("vagos/vago1").get());
  });

  it("C13 guia1 cannot read vago2 enrolled only in another guide's tour", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("vagos/vago2").get());
  });

  it("C13 guia1 cannot read a vago without any tour access", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("vagos/vago3").get());
  });

  it("C13 operador1 (no vagos.view) cannot read vagos", async () => {
    const db = ctx(getEnv(), "operador1").firestore();
    await assertFails(db.doc("vagos/vago1").get());
  });

  it("C13 admin1 (unrestricted role with vagos.view) reads every vago", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    const snapshot = await assertSucceeds(db.collection("vagos").limit(10).get());
    expect(snapshot.size).toBe(3);
  });
});

describe("C13 - vagos.guiaIdsConAcceso is derived data written only by functions", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C13 admin1 can create a vago without guiaIdsConAcceso", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc("vagos/nuevo").set({ nombre: "Nuevo", activo: true }));
  });

  it("C13 admin1 cannot create a vago that sets guiaIdsConAcceso", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("vagos/nuevo").set({ nombre: "Nuevo", guiaIdsConAcceso: ["g1"] }));
  });

  it("C13 admin1 can update a vago without touching guiaIdsConAcceso", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc("vagos/vago1").update({ nombre: "Renombrado" }));
  });

  it("C13 admin1 cannot grant a guide access by changing guiaIdsConAcceso", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("vagos/vago3").update({ guiaIdsConAcceso: ["g1"] }));
  });
});
