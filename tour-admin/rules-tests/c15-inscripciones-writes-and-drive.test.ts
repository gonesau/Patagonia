import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const EXISTING_INSCRIPCION = "tours/tour1/inscripciones/insc-tour1";
const NEW_INSCRIPCION = "tours/tour1/inscripciones/nueva";
const NEW_INSCRIPCION_DATA = { vagoId: "vago2", vagoNombre: "Vago Dos", estado: "inscrito" };

describe("C15 - restricted roles never write inscripciones", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C15 guiaTours1 (restricted role holding tours write permissions) cannot create an inscripcion on its own tour", async () => {
    const db = ctx(getEnv(), "guiaTours1").firestore();
    await assertFails(db.doc(NEW_INSCRIPCION).set(NEW_INSCRIPCION_DATA));
  });

  it("C15 guiaTours1 cannot update an inscripcion on its own tour", async () => {
    const db = ctx(getEnv(), "guiaTours1").firestore();
    await assertFails(db.doc(EXISTING_INSCRIPCION).update({ estado: "cancelado" }));
  });

  it("C15 guiaTours1 cannot change the vagoId of an inscripcion", async () => {
    const db = ctx(getEnv(), "guiaTours1").firestore();
    await assertFails(db.doc(EXISTING_INSCRIPCION).update({ vagoId: "vago2" }));
  });

  it("C15 guiaTours1 cannot delete an inscripcion", async () => {
    const db = ctx(getEnv(), "guiaTours1").firestore();
    await assertFails(db.doc(EXISTING_INSCRIPCION).delete());
  });

  it("C15 guia1 (default guide role) cannot create, update or delete inscripciones", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc(NEW_INSCRIPCION).set(NEW_INSCRIPCION_DATA));
    await assertFails(db.doc(EXISTING_INSCRIPCION).update({ estado: "cancelado" }));
    await assertFails(db.doc(EXISTING_INSCRIPCION).delete());
  });

  it("C15 guiaTours1 still updates the tour itself, so the restriction is specific to inscripciones", async () => {
    const db = ctx(getEnv(), "guiaTours1").firestore();
    await assertSucceeds(db.doc("tours/tour1").update({ nombre: "Renombrado" }));
  });
});

describe("C15 - unrestricted roles write inscripciones with an immutable identity", () => {
  const getEnv = useSeededRulesEnvironment();

  it.each(["editor1", "admin1"])("C15 %s can create an inscripcion with a valid vagoId", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertSucceeds(db.doc(NEW_INSCRIPCION).set(NEW_INSCRIPCION_DATA));
  });

  it.each([
    ["without vagoId", { vagoNombre: "Sin vago", estado: "inscrito" }],
    ["with a non-string vagoId", { vagoId: 42, estado: "inscrito" }],
    ["with a null vagoId", { vagoId: null, estado: "inscrito" }],
  ])("C15 editor1 cannot create an inscripcion %s", async (_label, data) => {
    const db = ctx(getEnv(), "editor1").firestore();
    await assertFails(db.doc(NEW_INSCRIPCION).set(data));
  });

  it.each(["editor1", "admin1"])("C15 %s can update non-identity fields", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertSucceeds(db.doc(EXISTING_INSCRIPCION).update({ estado: "cancelado" }));
  });

  it.each(["editor1", "admin1", "contador1"])("C15 %s cannot change the vagoId of an inscripcion", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.doc(EXISTING_INSCRIPCION).update({ vagoId: "vago2" }));
  });

  it("C15 admin1 cannot move an inscripcion by replacing the document with another vagoId", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc(EXISTING_INSCRIPCION).set({ vagoId: "vago2", estado: "inscrito" }));
  });

  it("C15 admin1 cannot drop the vagoId of an inscripcion", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc(EXISTING_INSCRIPCION).set({ estado: "inscrito" }));
  });

  it("C15 admin1 cannot add a tourId to an inscripcion", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc(EXISTING_INSCRIPCION).update({ tourId: "tour2" }));
  });

  it("C15 admin1 can delete an inscripcion while editor1 (no tours.delete) cannot", async () => {
    await assertFails(ctx(getEnv(), "editor1").firestore().doc(EXISTING_INSCRIPCION).delete());
    await assertSucceeds(ctx(getEnv(), "admin1").firestore().doc(EXISTING_INSCRIPCION).delete());
  });
});

describe("C15 - tours.driveCarpeta is written by the Admin SDK only", () => {
  const getEnv = useSeededRulesEnvironment();
  const driveRecord = { estado: "lista", id: "folder-1", url: "https://drive.example/folder-1" };

  async function seedDriveFolder(): Promise<void> {
    await getEnv().withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc("tours/tour1").update({ driveCarpeta: driveRecord });
    });
  }

  it.each(["admin1", "guiaTours1"])("C15 %s cannot create a tour that carries driveCarpeta", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.doc("tours/nuevo").set({ nombre: "Nuevo", guiaId: "g1", driveCarpeta: driveRecord }));
  });

  it("C15 admin1 can still create a tour without driveCarpeta", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc("tours/nuevo").set({ nombre: "Nuevo", guiaId: "g1" }));
  });

  it.each(["admin1", "guiaTours1"])("C15 %s cannot add driveCarpeta to an existing tour", async (uid) => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.doc("tours/tour1").update({ driveCarpeta: driveRecord }));
  });

  it("C15 admin1 cannot change the folder id of an existing driveCarpeta", async () => {
    await seedDriveFolder();
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("tours/tour1").update({ "driveCarpeta.id": "attacker-folder" }));
  });

  it("C15 admin1 cannot replace driveCarpeta with null", async () => {
    await seedDriveFolder();
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("tours/tour1").update({ driveCarpeta: null }));
  });

  it("C15 admin1 cannot drop driveCarpeta by replacing the whole tour document", async () => {
    await seedDriveFolder();
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("tours/tour1").set({ nombre: "Tour tour1", guiaId: "g1", estado: "programado" }));
  });

  it.each(["admin1", "guiaTours1"])("C15 %s can still edit other fields of a tour that has a Drive folder", async (uid) => {
    await seedDriveFolder();
    const db = ctx(getEnv(), uid).firestore();
    await assertSucceeds(db.doc("tours/tour1").update({ nombre: "Renombrado" }));
  });
});

describe("C15 - legacy driveFolderId and driveFolderUrl are written by the Admin SDK only", () => {
  const getEnv = useSeededRulesEnvironment();
  const legacyFields = { driveFolderId: "folder-1", driveFolderUrl: "https://drive.example/folder-1" };

  async function seedLegacyDriveFolder(): Promise<void> {
    await getEnv().withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc("tours/tour1").update(legacyFields);
    });
  }

  it.each([
    ["driveFolderId", { driveFolderId: "attacker-folder" }],
    ["driveFolderUrl", { driveFolderUrl: "https://evil.example/phish" }],
    ["both legacy fields", legacyFields],
  ])("C15 admin1 and guiaTours1 cannot create a tour carrying %s", async (_label, fields) => {
    for (const uid of ["admin1", "guiaTours1"]) {
      const db = ctx(getEnv(), uid).firestore();
      await assertFails(db.doc(`tours/nuevo-${uid}`).set({ nombre: "Nuevo", guiaId: "g1", ...fields }));
    }
  });

  it.each([
    ["driveFolderId", { driveFolderId: "attacker-folder" }],
    ["driveFolderUrl", { driveFolderUrl: "https://evil.example/phish" }],
  ])("C15 admin1 and guiaTours1 cannot add %s to an existing tour", async (_label, fields) => {
    for (const uid of ["admin1", "guiaTours1"]) {
      const db = ctx(getEnv(), uid).firestore();
      await assertFails(db.doc("tours/tour1").update(fields));
    }
  });

  it("C15 admin1 cannot rewrite or clear existing legacy folder fields", async () => {
    await seedLegacyDriveFolder();
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc("tours/tour1").update({ driveFolderUrl: "https://evil.example/phish" }));
    await assertFails(db.doc("tours/tour1").update({ driveFolderId: null }));
    await assertFails(db.doc("tours/tour1").set({ nombre: "Tour tour1", guiaId: "g1", estado: "programado" }));
  });

  it("C15 admin1 can still create a tour without Drive fields and edit tours that have legacy fields", async () => {
    await seedLegacyDriveFolder();
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc("tours/nuevo").set({ nombre: "Nuevo", guiaId: "g1" }));
    await assertSucceeds(db.doc("tours/tour1").update({ nombre: "Renombrado" }));
  });
});
