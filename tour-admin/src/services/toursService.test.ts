import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDocs: vi.fn() }));

vi.mock("./firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  addDoc: vi.fn(),
  collection: vi.fn(() => "tours-ref"),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: mocks.getDocs,
  limit: vi.fn((count: number) => ({ kind: "limit", count })),
  orderBy: vi.fn((field: string, direction?: string) => ({ kind: "orderBy", field, direction })),
  query: vi.fn((...parts: unknown[]) => parts),
  serverTimestamp: vi.fn(() => "ts"),
  startAfter: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn((field: string, operator: string, value: unknown) => ({ kind: "where", field, operator, value })),
}));

import { toursService } from "./toursService";

const RANGE_START = new Date("2026-01-01T00:00:00Z");
const RANGE_END = new Date("2026-02-01T00:00:00Z");

function emptySnapshot() {
  return { docs: [] };
}

describe("toursService fail-closed scoping for assigned guides", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getDocs.mockResolvedValue(emptySnapshot());
  });

  it.each(["", "   "])("listPage with a blank guide id %j returns nothing without querying", async (guiaId) => {
    await expect(toursService.listPage({ guiaId })).resolves.toEqual({ items: [] });

    expect(mocks.getDocs).not.toHaveBeenCalled();
  });

  it("list with a blank guide id returns nothing without querying", async () => {
    await expect(toursService.list("")).resolves.toEqual([]);

    expect(mocks.getDocs).not.toHaveBeenCalled();
  });

  it("listBetween with a blank guide id returns nothing without querying", async () => {
    await expect(toursService.listBetween(RANGE_START, RANGE_END, { guiaId: "" })).resolves.toEqual([]);

    expect(mocks.getDocs).not.toHaveBeenCalled();
  });

  it("listPage with a guide id queries only the tours assigned to that guide", async () => {
    await toursService.listPage({ guiaId: "g1" });

    expect(mocks.getDocs).toHaveBeenCalledTimes(2);
  });

  it("listPage without a guide id lists the catalog for unrestricted roles", async () => {
    await toursService.listPage({});

    expect(mocks.getDocs).toHaveBeenCalledTimes(1);
  });
});
