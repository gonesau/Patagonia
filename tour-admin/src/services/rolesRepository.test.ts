import { beforeEach, describe, expect, it, vi } from "vitest";

const getDocMock = vi.fn();
const getDocsMock = vi.fn();

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: vi.fn((_db: unknown, _collectionName: string, id: string) => ({ id })),
  getDoc: (...args: unknown[]) => getDocMock(...args),
  getDocs: (...args: unknown[]) => getDocsMock(...args),
  orderBy: vi.fn((field: string) => ({ field })),
  query: vi.fn((...parts: unknown[]) => parts),
}));

vi.mock("./firebase", () => ({
  db: {},
}));

import { rolesRepository } from "./rolesRepository";

describe("rolesRepository fallbacks", () => {
  beforeEach(() => {
    getDocMock.mockReset();
    getDocsMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("getByIdWithFallback returns default role when Firestore denies read", async () => {
    getDocMock.mockRejectedValue({ code: "permission-denied", message: "Missing or insufficient permissions." });

    const role = await rolesRepository.getByIdWithFallback("admin");

    expect(role?.id).toBe("admin");
    expect(role?.verFinanzas).toBe(true);
    expect(role?.permisos.roles.view).toBe(true);
  });

  it("listAll returns default system roles when query fails", async () => {
    getDocsMock.mockRejectedValue({ code: "permission-denied", message: "Missing or insufficient permissions." });

    const roles = await rolesRepository.listAll();

    expect(roles.map((role) => role.id).sort()).toEqual(["admin", "guia", "operador"]);
  });
});
