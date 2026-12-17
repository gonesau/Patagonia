import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeAdminDb } from "../testing/fakeAdminDb";

vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import {
  crearRateLimitRepositoryEnMemoria,
  firestoreRateLimitRepository,
  REGISTRO_RATE_LIMITS_COLLECTION,
} from "./rateLimitRepository";

const claveHash = "a".repeat(64);
const expiraEn = new Date("2026-09-08T12:20:00.000Z");

describe("firestoreRateLimitRepository", () => {
  beforeEach(() => {
    fakeAdminDb.reset();
  });

  it("crea el contador en 1 con expiraEn como Timestamp para la politica TTL", async () => {
    const contador = await firestoreRateLimitRepository.incrementar({ claveHash, expiraEn });
    const guardado = fakeAdminDb.read(`${REGISTRO_RATE_LIMITS_COLLECTION}/${claveHash}`);
    expect(contador).toBe(1);
    expect(guardado?.contador).toBe(1);
    expect(guardado?.expiraEn).toBeInstanceOf(Timestamp);
    expect((guardado?.expiraEn as Timestamp).toDate()).toEqual(expiraEn);
  });

  it("incrementa el contador existente", async () => {
    await firestoreRateLimitRepository.incrementar({ claveHash, expiraEn });
    await firestoreRateLimitRepository.incrementar({ claveHash, expiraEn });
    const tercero = await firestoreRateLimitRepository.incrementar({ claveHash, expiraEn });
    expect(tercero).toBe(3);
  });

  it("ignora contadores corruptos y reinicia desde 1", async () => {
    fakeAdminDb.reset({ [`${REGISTRO_RATE_LIMITS_COLLECTION}/${claveHash}`]: { contador: "x", expiraEn } });
    expect(await firestoreRateLimitRepository.incrementar({ claveHash, expiraEn })).toBe(1);
  });

  it("usa el hash como id del documento y no guarda la IP", async () => {
    await firestoreRateLimitRepository.incrementar({ claveHash, expiraEn });
    expect(fakeAdminDb.listPaths(REGISTRO_RATE_LIMITS_COLLECTION)).toEqual([
      `${REGISTRO_RATE_LIMITS_COLLECTION}/${claveHash}`,
    ]);
    expect(Object.keys(fakeAdminDb.read(`${REGISTRO_RATE_LIMITS_COLLECTION}/${claveHash}`) ?? {}).sort()).toEqual([
      "contador",
      "expiraEn",
    ]);
  });
});

describe("crearRateLimitRepositoryEnMemoria", () => {
  it("cuenta de forma independiente por clave", async () => {
    const repo = crearRateLimitRepositoryEnMemoria();
    expect(await repo.incrementar({ claveHash: "a", expiraEn })).toBe(1);
    expect(await repo.incrementar({ claveHash: "a", expiraEn })).toBe(2);
    expect(await repo.incrementar({ claveHash: "b", expiraEn })).toBe(1);
  });
});
