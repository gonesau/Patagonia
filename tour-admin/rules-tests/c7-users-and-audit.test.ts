import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import "firebase/compat/firestore";
import { describe, it } from "vitest";
import { ctx, useSeededRulesEnvironment } from "./helpers/testEnvironment";

const TARGET_USER_PATH = "usuarios_sistema/operador1";

describe("C7 - privilege escalation through usuarios.update", () => {
  const getEnv = useSeededRulesEnvironment();

  it("C7 userManager1 (usuarios.update) cannot change guiaId of another user", async () => {
    const db = ctx(getEnv(), "userManager1").firestore();
    await assertFails(db.doc(TARGET_USER_PATH).update({ guiaId: "g2" }));
  });

  it("C7 userManager1 (usuarios.update) cannot change activo of another user", async () => {
    const db = ctx(getEnv(), "userManager1").firestore();
    await assertFails(db.doc(TARGET_USER_PATH).update({ activo: false }));
  });

  it("C7 userManager1 (usuarios.update) cannot change rol of another user", async () => {
    const db = ctx(getEnv(), "userManager1").firestore();
    await assertFails(db.doc(TARGET_USER_PATH).update({ rol: "admin" }));
  });

  it("C7 userManager1 can update a non-privileged field of another user", async () => {
    const db = ctx(getEnv(), "userManager1").firestore();
    await assertSucceeds(db.doc(TARGET_USER_PATH).update({ nombre: "Operador Renombrado" }));
  });

  it("C7 admin1 (roles.update) can change guiaId of another user", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc(TARGET_USER_PATH).update({ guiaId: "g2" }));
  });

  it("C7 admin1 (roles.update) can change activo of another user", async () => {
    const db = ctx(getEnv(), "admin1").firestore();
    await assertSucceeds(db.doc(TARGET_USER_PATH).update({ activo: false }));
  });

  it("C7 guia1 cannot change its own guiaId", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("usuarios_sistema/guia1").update({ guiaId: "g2" }));
  });

  it("C7 guia1 cannot change its own rol", async () => {
    const db = ctx(getEnv(), "guia1").firestore();
    await assertFails(db.doc("usuarios_sistema/guia1").update({ rol: "admin" }));
  });
});

describe("C7 - auditoria integrity", () => {
  const getEnv = useSeededRulesEnvironment();
  const uid = "operador1";

  function buildAuditEntry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      usuarioId: uid,
      usuarioEmail: `${uid}@test.com`,
      accion: "tour.update",
      entidad: "tours",
      timestamp: firebase.firestore.FieldValue.serverTimestamp(),
      ...overrides,
    };
  }

  function withoutField(entry: Record<string, unknown>, field: string): Record<string, unknown> {
    const copy = { ...entry };
    delete copy[field];
    return copy;
  }

  it("C7 auditoria create passes when usuarioId, email and timestamp are authentic", async () => {
    const db = ctx(getEnv(), uid).firestore();
    await assertSucceeds(db.collection("auditoria").add(buildAuditEntry()));
  });

  it("C7 auditoria create fails when email differs from the token email", async () => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.collection("auditoria").add(buildAuditEntry({ usuarioEmail: "otro@test.com" })));
  });

  it("C7 auditoria create fails when timestamp is not request.time", async () => {
    const db = ctx(getEnv(), uid).firestore();
    const forgedTimestamp = firebase.firestore.Timestamp.fromMillis(0);
    await assertFails(db.collection("auditoria").add(buildAuditEntry({ timestamp: forgedTimestamp })));
  });

  it("C7 auditoria create fails when timestamp is missing", async () => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.collection("auditoria").add(withoutField(buildAuditEntry(), "timestamp")));
  });

  it("C7 auditoria create fails when accion is missing", async () => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.collection("auditoria").add(withoutField(buildAuditEntry(), "accion")));
  });

  it("C7 auditoria create fails when usuarioId belongs to another user", async () => {
    const db = ctx(getEnv(), uid).firestore();
    await assertFails(db.collection("auditoria").add(buildAuditEntry({ usuarioId: "admin1" })));
  });

  it("C7 auditoria entries cannot be updated or deleted", async () => {
    const db = ctx(getEnv(), uid).firestore();
    const reference = await assertSucceeds(db.collection("auditoria").add(buildAuditEntry()));
    await assertFails(reference.update({ accion: "tampered" }));
    await assertFails(reference.delete());
  });
});
