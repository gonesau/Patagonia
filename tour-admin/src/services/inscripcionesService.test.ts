import { FirebaseError } from "firebase/app";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Vago } from "@/types/vago.types";

const mocks = vi.hoisted(() => ({
  callable: vi.fn(),
  httpsCallable: vi.fn(),
  getDocs: vi.fn(),
  getCountFromServer: vi.fn(),
  addDoc: vi.fn(),
}));

vi.mock("firebase/functions", () => ({ httpsCallable: mocks.httpsCallable }));
vi.mock("./firebase", () => ({ db: {}, getFirebaseFunctions: () => ({}) }));
vi.mock("firebase/firestore", () => ({
  addDoc: mocks.addDoc,
  collection: vi.fn(() => "inscripciones-ref"),
  doc: vi.fn(),
  getCountFromServer: mocks.getCountFromServer,
  getDocs: mocks.getDocs,
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  runTransaction: vi.fn(),
  serverTimestamp: vi.fn(() => "ts"),
  startAfter: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
}));

import { inscripcionesService } from "./inscripcionesService";

const WITH_FINANCES = { canViewFinancials: true };
const WITHOUT_FINANCES = { canViewFinancials: false };

const vago: Vago = {
  id: "vago-1",
  nombre: "Ana",
  apellido: "Lopez",
  activo: true,
  creadoEn: new Date(),
  creadoPor: "admin",
};

function sanitizedPage(items: Array<Record<string, unknown>>, hasMore = false) {
  return { data: { items, hasMore } };
}

function sanitizedItem(id: string, vagoId: string, estado = "inscrito"): Record<string, unknown> {
  return { id, vagoId, vagoNombre: `Nombre ${vagoId}`, estado };
}

describe("inscripcionesService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.httpsCallable.mockReturnValue(mocks.callable);
    mocks.addDoc.mockResolvedValue({ id: "new-inscripcion" });
  });

  describe("listByTour", () => {
    it("reads directly from Firestore when the role has finance access", async () => {
      mocks.getDocs.mockResolvedValue({
        docs: [{ id: "i1", data: () => ({ vagoId: "v1", montoTotal: 100, estadoPago: "parcial" }) }],
      });

      const items = await inscripcionesService.listByTour("tour-1", WITH_FINANCES);

      expect(items).toEqual([{ id: "i1", vagoId: "v1", montoTotal: 100, estadoPago: "parcial" }]);
      expect(mocks.httpsCallable).not.toHaveBeenCalled();
    });

    it("never reads Firestore directly when the role has no finance access", async () => {
      mocks.callable.mockResolvedValue(sanitizedPage([sanitizedItem("i1", "v1")]));

      const items = await inscripcionesService.listByTour("tour-1", WITHOUT_FINANCES);

      expect(mocks.httpsCallable).toHaveBeenCalledWith(expect.anything(), "listarInscripcionesTour");
      expect(mocks.callable).toHaveBeenCalledWith(expect.objectContaining({ tourId: "tour-1" }));
      expect(mocks.getDocs).not.toHaveBeenCalled();
      expect(items).toHaveLength(1);
    });

    it("fills neutral financial values because the callable omits them", async () => {
      mocks.callable.mockResolvedValue(sanitizedPage([sanitizedItem("i1", "v1", "confirmado")]));

      const [item] = await inscripcionesService.listByTour("tour-1", WITHOUT_FINANCES);

      expect(item).toMatchObject({
        id: "i1",
        vagoId: "v1",
        estado: "confirmado",
        montoTotal: 0,
        montoPagado: 0,
        montoCobrado: 0,
        montoDevuelto: 0,
        estadoPago: "pendiente",
      });
    });

    it("ignores financial amounts even if a response unexpectedly carries them", async () => {
      mocks.callable.mockResolvedValue(
        sanitizedPage([{ ...sanitizedItem("i1", "v1"), montoTotal: 999, estadoPago: "completo" }]),
      );

      const [item] = await inscripcionesService.listByTour("tour-1", WITHOUT_FINANCES);

      expect(item.montoTotal).toBe(0);
      expect(item.estadoPago).toBe("pendiente");
    });

    it("returns an empty list when the callable answers with an unexpected shape", async () => {
      mocks.callable.mockResolvedValue({ data: "unexpected" });

      await expect(inscripcionesService.listByTour("tour-1", WITHOUT_FINANCES)).resolves.toEqual([]);
    });
  });

  describe("createForTour without finance access", () => {
    it("checks capacity and duplicates through the callable, then creates the inscripcion", async () => {
      mocks.callable.mockResolvedValue(sanitizedPage([sanitizedItem("i1", "other")]));

      const id = await inscripcionesService.createForTour("tour-1", vago, 0, "guide", 10, WITHOUT_FINANCES);

      expect(id).toBe("new-inscripcion");
      expect(mocks.getDocs).not.toHaveBeenCalled();
      expect(mocks.getCountFromServer).not.toHaveBeenCalled();
    });

    it("rejects a vago that is already enrolled", async () => {
      mocks.callable.mockResolvedValue(sanitizedPage([sanitizedItem("i1", "vago-1")]));

      await expect(
        inscripcionesService.createForTour("tour-1", vago, 0, "guide", 10, WITHOUT_FINANCES),
      ).rejects.toThrow("ya está inscrito");
      expect(mocks.addDoc).not.toHaveBeenCalled();
    });

    it("rejects when the active inscripciones reach the capacity, ignoring cancelled ones", async () => {
      mocks.callable.mockResolvedValue(
        sanitizedPage([sanitizedItem("i1", "a"), sanitizedItem("i2", "b"), sanitizedItem("i3", "c", "cancelado")]),
      );

      await expect(
        inscripcionesService.createForTour("tour-1", vago, 0, "guide", 2, WITHOUT_FINANCES),
      ).rejects.toThrow("No hay cupos");
    });

    it("refuses to decide on a truncated list", async () => {
      mocks.callable.mockResolvedValue(sanitizedPage([sanitizedItem("i1", "a")], true));

      await expect(
        inscripcionesService.createForTour("tour-1", vago, 0, "guide", 10, WITHOUT_FINANCES),
      ).rejects.toThrow("demasiadas inscripciones");
      expect(mocks.addDoc).not.toHaveBeenCalled();
    });
  });

  describe("countActivas", () => {
    it("counts directly when Firestore allows it", async () => {
      mocks.getCountFromServer.mockResolvedValue({ data: () => ({ count: 3 }) });

      await expect(inscripcionesService.countActivas("tour-1")).resolves.toBe(3);
      expect(mocks.httpsCallable).not.toHaveBeenCalled();
    });

    it("falls back to the sanitized callable when the rules deny the direct count", async () => {
      mocks.getCountFromServer.mockRejectedValue(new FirebaseError("permission-denied", "denied"));
      mocks.callable.mockResolvedValue(
        sanitizedPage([sanitizedItem("i1", "a"), sanitizedItem("i2", "b", "cancelado"), sanitizedItem("i3", "c")]),
      );

      await expect(inscripcionesService.countActivas("tour-1")).resolves.toBe(2);
    });

    it("does not hide unrelated Firestore failures", async () => {
      mocks.getCountFromServer.mockRejectedValue(new FirebaseError("unavailable", "offline"));

      await expect(inscripcionesService.countActivas("tour-1")).rejects.toThrow("offline");
      expect(mocks.httpsCallable).not.toHaveBeenCalled();
    });
  });
});
