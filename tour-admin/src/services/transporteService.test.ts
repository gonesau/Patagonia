import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDocs: vi.fn() }));

vi.mock("./firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  addDoc: vi.fn(),
  collection: vi.fn(() => "transporte-ref"),
  deleteField: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: mocks.getDocs,
  limit: vi.fn((count: number) => ({ kind: "limit", count })),
  orderBy: vi.fn((field: string) => ({ kind: "orderBy", field })),
  query: vi.fn((...parts: unknown[]) => parts),
  serverTimestamp: vi.fn(() => "ts"),
  updateDoc: vi.fn(),
  where: vi.fn(),
}));

import { query } from "firebase/firestore";
import { transporteService } from "./transporteService";

function unitSnapshot(id: string, data: Record<string, unknown>) {
  return { id, data: () => data };
}

describe("transporteService.list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("bounds the query with a limit", async () => {
    mocks.getDocs.mockResolvedValue({ docs: [] });

    await transporteService.list();

    const [, , limitConstraint] = vi.mocked(query).mock.calls[0] as unknown[];
    expect(limitConstraint).toEqual({ kind: "limit", count: 200 });
  });

  it("hides inactive and permanently deleted units", async () => {
    mocks.getDocs.mockResolvedValue({
      docs: [
        unitSnapshot("t1", { empresa: "A", activo: true }),
        unitSnapshot("t2", { empresa: "B", activo: false }),
        unitSnapshot("t3", { empresa: "C", activo: true, eliminadoDefinitivamente: true }),
      ],
    });

    const units = await transporteService.list();

    expect(units.map((unit) => unit.id)).toEqual(["t1"]);
  });
});
