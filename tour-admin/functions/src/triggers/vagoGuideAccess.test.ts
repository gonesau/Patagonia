import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { handleInscripcionWrite } from "./onInscripcionEscrita";
import { handleTourGuidesChange } from "./onTourGuiasCambiadas";
import { collectTourGuideIds, haveSameGuideIds, syncVagoGuideAccess } from "./vagoGuideAccess";

function seedBase(): Record<string, Record<string, unknown>> {
  return {
    "vagos/v1": { nombre: "Ana" },
    "vagos/v2": { nombre: "Luis" },
    "tours/t1": { guiaId: "g1" },
    "tours/t2": { guiaId: "g2", guiaIds: ["g2", "g3"] },
    "tours/t3": { guiaId: "g4" },
  };
}

function guideAccessOf(vagoId: string): unknown {
  return fakeAdminDb.read(`vagos/${vagoId}`)?.guiaIdsConAcceso;
}

describe("collectTourGuideIds", () => {
  it("merges guiaId and guiaIds without duplicates, sorted", () => {
    expect(collectTourGuideIds({ guiaId: "g2", guiaIds: ["g3", "g2"] })).toEqual(["g2", "g3"]);
  });

  it("ignores malformed values and missing tours", () => {
    expect(collectTourGuideIds({ guiaId: 7, guiaIds: "g1" })).toEqual([]);
    expect(collectTourGuideIds(undefined)).toEqual([]);
  });
});

describe("haveSameGuideIds", () => {
  it("compares sorted lists", () => {
    expect(haveSameGuideIds(["a", "b"], ["a", "b"])).toBe(true);
    expect(haveSameGuideIds(["a"], ["a", "b"])).toBe(false);
  });
});

describe("syncVagoGuideAccess", () => {
  it("grants the guides of every tour where the vago has an active inscripcion", async () => {
    fakeAdminDb.reset({
      ...seedBase(),
      "tours/t1/inscripciones/i1": { vagoId: "v1", estado: "confirmado" },
      "tours/t2/inscripciones/i2": { vagoId: "v1", estado: "inscrito" },
      "tours/t3/inscripciones/i3": { vagoId: "v2", estado: "inscrito" },
    });

    await syncVagoGuideAccess("v1");

    expect(guideAccessOf("v1")).toEqual(["g1", "g2", "g3"]);
    expect(guideAccessOf("v2")).toBeUndefined();
  });

  it("ignores cancelled inscripciones", async () => {
    fakeAdminDb.reset({
      ...seedBase(),
      "tours/t1/inscripciones/i1": { vagoId: "v1", estado: "cancelado" },
      "tours/t2/inscripciones/i2": { vagoId: "v1", estado: "inscrito" },
    });

    await syncVagoGuideAccess("v1");

    expect(guideAccessOf("v1")).toEqual(["g2", "g3"]);
  });

  it("revokes access when the last active inscripcion is cancelled", async () => {
    fakeAdminDb.reset({
      ...seedBase(),
      "vagos/v1": { nombre: "Ana", guiaIdsConAcceso: ["g1"] },
      "tours/t1/inscripciones/i1": { vagoId: "v1", estado: "cancelado" },
    });

    await syncVagoGuideAccess("v1");

    expect(guideAccessOf("v1")).toEqual([]);
  });

  it("does not write when the stored value is already correct", async () => {
    fakeAdminDb.reset({
      ...seedBase(),
      "vagos/v1": { nombre: "Ana", guiaIdsConAcceso: ["g1"] },
      "tours/t1/inscripciones/i1": { vagoId: "v1", estado: "inscrito" },
    });
    const writeSpy = vi.spyOn(fakeAdminDb, "write");

    await syncVagoGuideAccess("v1");

    expect(writeSpy).not.toHaveBeenCalled();
    writeSpy.mockRestore();
  });

  it("does nothing when the vago document does not exist", async () => {
    fakeAdminDb.reset({ ...seedBase(), "tours/t1/inscripciones/i1": { vagoId: "ghost", estado: "inscrito" } });

    await syncVagoGuideAccess("ghost");

    expect(fakeAdminDb.read("vagos/ghost")).toBeUndefined();
  });
});

describe("handleInscripcionWrite", () => {
  beforeEach(() => {
    fakeAdminDb.reset({ ...seedBase(), "tours/t1/inscripciones/i1": { vagoId: "v1", estado: "inscrito" } });
  });

  it("grants access when an inscripcion is created", async () => {
    await handleInscripcionWrite("t1", undefined, { vagoId: "v1", estado: "inscrito" });

    expect(guideAccessOf("v1")).toEqual(["g1"]);
    expect(fakeAdminDb.read("tours/t1")).toMatchObject({ inscritosActivos: 1 });
  });

  it("revokes access when the inscripcion is cancelled", async () => {
    await handleInscripcionWrite("t1", undefined, { vagoId: "v1", estado: "inscrito" });
    fakeAdminDb.write("tours/t1/inscripciones/i1", { vagoId: "v1", estado: "cancelado" });

    await handleInscripcionWrite("t1", { vagoId: "v1", estado: "inscrito" }, { vagoId: "v1", estado: "cancelado" });

    expect(guideAccessOf("v1")).toEqual([]);
    expect(fakeAdminDb.read("tours/t1")).toMatchObject({ inscritosActivos: 0 });
  });

  it("revokes access when the inscripcion is deleted", async () => {
    await handleInscripcionWrite("t1", undefined, { vagoId: "v1", estado: "inscrito" });
    fakeAdminDb.remove("tours/t1/inscripciones/i1");

    await handleInscripcionWrite("t1", { vagoId: "v1", estado: "inscrito" }, undefined);

    expect(guideAccessOf("v1")).toEqual([]);
  });

  it("skips every recalculation when only unrelated fields change", async () => {
    const writeSpy = vi.spyOn(fakeAdminDb, "write");

    await handleInscripcionWrite(
      "t1",
      { vagoId: "v1", estado: "inscrito", montoPagado: 0 },
      { vagoId: "v1", estado: "inscrito", montoPagado: 10 },
    );

    expect(writeSpy).not.toHaveBeenCalled();
    writeSpy.mockRestore();
  });

  it("does not touch vagos for a cancelled inscripcion that was created cancelled", async () => {
    await handleInscripcionWrite("t1", undefined, { vagoId: "v2", estado: "cancelado" });

    expect(guideAccessOf("v2")).toBeUndefined();
  });
});

describe("handleTourGuidesChange", () => {
  beforeEach(() => {
    fakeAdminDb.reset({
      ...seedBase(),
      "vagos/v1": { nombre: "Ana", guiaIdsConAcceso: ["g1"] },
      "tours/t1/inscripciones/i1": { vagoId: "v1", estado: "inscrito" },
      "tours/t1/inscripciones/i2": { vagoId: "v2", estado: "cancelado" },
    });
  });

  it("moves access to the new guide when the tour is reassigned", async () => {
    fakeAdminDb.write("tours/t1", { guiaId: "g9" });

    await handleTourGuidesChange("t1", { guiaId: "g1" }, { guiaId: "g9" });

    expect(guideAccessOf("v1")).toEqual(["g9"]);
    expect(guideAccessOf("v2")).toBeUndefined();
  });

  it("revokes access when the tour is deleted", async () => {
    fakeAdminDb.remove("tours/t1");

    await handleTourGuidesChange("t1", { guiaId: "g1" }, undefined);

    expect(guideAccessOf("v1")).toEqual([]);
  });

  it("ignores updates that do not change the guides", async () => {
    const writeSpy = vi.spyOn(fakeAdminDb, "write");

    await handleTourGuidesChange("t1", { guiaId: "g1", nombre: "A" }, { guiaId: "g1", nombre: "B" });

    expect(writeSpy).not.toHaveBeenCalled();
    writeSpy.mockRestore();
  });

  it("ignores tour creation", async () => {
    const writeSpy = vi.spyOn(fakeAdminDb, "write");

    await handleTourGuidesChange("t1", undefined, { guiaId: "g1" });

    expect(writeSpy).not.toHaveBeenCalled();
    writeSpy.mockRestore();
  });
});
