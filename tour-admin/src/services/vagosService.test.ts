import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDocs: vi.fn() }));

vi.mock("./firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  addDoc: vi.fn(),
  collection: vi.fn(() => "vagos-ref"),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: mocks.getDocs,
  limit: vi.fn((count: number) => ({ kind: "limit", count })),
  orderBy: vi.fn((field: string, direction?: string) => ({ kind: "orderBy", field, direction })),
  query: vi.fn((...parts: unknown[]) => parts),
  serverTimestamp: vi.fn(() => "ts"),
  startAfter: vi.fn((cursor: unknown) => ({ kind: "startAfter", cursor })),
  updateDoc: vi.fn(),
  where: vi.fn((field: string, operator: string, value: unknown) => ({ kind: "where", field, operator, value })),
}));

import { query } from "firebase/firestore";
import { vagosService } from "./vagosService";

function vagoSnapshot(id: string, data: Record<string, unknown>) {
  return { id, data: () => data };
}

function lastQueryParts(): unknown[] {
  const calls = vi.mocked(query).mock.calls;
  return calls[calls.length - 1] as unknown[];
}

describe("vagosService.listPageAssignedToGuia", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("queries with array-contains on the guide id, the active filter and a limit", async () => {
    mocks.getDocs.mockResolvedValue({ docs: [] });

    await vagosService.listPageAssignedToGuia("g1", { pageSize: 10 });

    expect(lastQueryParts()).toEqual([
      "vagos-ref",
      { kind: "where", field: "guiaIdsConAcceso", operator: "array-contains", value: "g1" },
      { kind: "where", field: "activo", operator: "==", value: true },
      { kind: "orderBy", field: "creadoEn", direction: "desc" },
      { kind: "limit", count: 10 },
    ]);
  });

  it("does not query Firestore without a guide id", async () => {
    await expect(vagosService.listPageAssignedToGuia("  ")).resolves.toEqual({ items: [] });

    expect(mocks.getDocs).not.toHaveBeenCalled();
  });

  it("hides permanently deleted vagos and filters by the normalized search term locally", async () => {
    mocks.getDocs.mockResolvedValue({
      docs: [
        vagoSnapshot("v1", { nombre: "Ana", activo: true, searchPrefixes: ["ana", "an", "a"] }),
        vagoSnapshot("v2", { nombre: "Luis", activo: true, searchPrefixes: ["luis"] }),
        vagoSnapshot("v3", { nombre: "Ana", activo: true, eliminadoDefinitivamente: true, searchPrefixes: ["ana"] }),
      ],
    });

    const page = await vagosService.listPageAssignedToGuia("g1", { searchTerm: "  ANA " });

    expect(page.items.map((item) => item.id)).toEqual(["v1"]);
  });

  it("offers the next cursor only when the page is full", async () => {
    const docs = [vagoSnapshot("v1", { activo: true }), vagoSnapshot("v2", { activo: true })];
    mocks.getDocs.mockResolvedValue({ docs });

    const fullPage = await vagosService.listPageAssignedToGuia("g1", { pageSize: 2 });
    const partialPage = await vagosService.listPageAssignedToGuia("g1", { pageSize: 5 });

    expect(fullPage.nextCursor).toBe(docs[1]);
    expect(partialPage.nextCursor).toBeUndefined();
  });
});

describe("vagosService.listPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("always bounds the query with a limit", async () => {
    mocks.getDocs.mockResolvedValue({ docs: [] });

    await vagosService.listPage({ pageSize: 15 });

    expect(lastQueryParts()).toContainEqual({ kind: "limit", count: 15 });
  });
});
