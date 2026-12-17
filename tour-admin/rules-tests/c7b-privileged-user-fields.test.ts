import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { describe, it } from "vitest";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const TARGET_USER_PATH = "usuarios_sistema/operador1";
const ADMIN_USER_PATH = "usuarios_sistema/admin1";
const SECOND_ADMIN_PATH = "usuarios_sistema/inactivo1";

describe("C7b - admin role is reserved to admins", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C7b user with usuarios.update and roles.update cannot assign rol admin", async () => {
    const db = ctx(getEnv(), "userRoleManager1").firestore();
    await assertFails(db.doc(TARGET_USER_PATH).update({ rol: "admin" }));
  });

  it("C7b user with usuarios.update and roles.update can assign a non-admin rol", async () => {
    const db = ctx(getEnv(), "userRoleManager1").firestore();
    await assertSucceeds(db.doc(TARGET_USER_PATH).update({ rol: "guia", guiaId: "g1" }));
  });

  it("C7b user with usuarios.update and roles.update cannot modify an admin document", async () => {
    const db = ctx(getEnv(), "userRoleManager1").firestore();
    await assertFails(db.doc(SECOND_ADMIN_PATH).update({ nombre: "Renombrado" }));
    await assertFails(db.doc(SECOND_ADMIN_PATH).update({ rol: "operador" }));
    await assertFails(db.doc(SECOND_ADMIN_PATH).update({ activo: false }));
  });

  it("C7b admin can assign rol admin to another user", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc(TARGET_USER_PATH).update({ rol: "admin" }));
  });

  it("C7b admin can modify another admin document", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc(SECOND_ADMIN_PATH).update({ nombre: "Renombrado" }));
  });
});

describe("C7b - privileged fields need roles.update", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C7b usuarios.update alone cannot write eliminadoDefinitivamente", async () => {
    const db = ctx(getEnv(), "userManager1").firestore();
    await assertFails(db.doc(TARGET_USER_PATH).update({ eliminadoDefinitivamente: true }));
  });

  it("C7b usuarios.update alone cannot write email", async () => {
    const db = ctx(getEnv(), "userManager1").firestore();
    await assertFails(db.doc(TARGET_USER_PATH).update({ email: "otro@test.com" }));
  });

  it("C7b usuarios.update alone cannot write invitacionPendiente or unknown fields", async () => {
    const db = ctx(getEnv(), "userManager1").firestore();
    await assertFails(db.doc(TARGET_USER_PATH).update({ invitacionPendiente: true }));
    await assertFails(db.doc(TARGET_USER_PATH).update({ campoDesconocido: "x" }));
  });

  it("C7b admin can write eliminadoDefinitivamente and email", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc(TARGET_USER_PATH).update({ eliminadoDefinitivamente: true }));
    await assertSucceeds(db.doc(TARGET_USER_PATH).update({ email: "nuevo@test.com" }));
  });

  it("C7b admin cannot modify its own document beyond ultimoAcceso and actualizadoEn", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertFails(db.doc(ADMIN_USER_PATH).update({ nombre: "Propio" }));
    await assertSucceeds(db.doc(ADMIN_USER_PATH).update({ ultimoAcceso: new Date() }));
  });
});
