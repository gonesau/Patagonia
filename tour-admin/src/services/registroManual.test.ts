import { describe, expect, it, vi } from "vitest";
import { TELEFONO_REQUERIDO_MESSAGE, vagoFormSchema } from "@/utils/validaciones";

describe("vagoFormSchema", () => {
  it("acepta alta manual sin email si hay teléfono", () => {
    const parsed = vagoFormSchema.safeParse({
      nombre: "Ana",
      apellido: "Lopez",
      email: "",
      telefono: "7000-1111",
    });
    expect(parsed.success).toBe(true);
  });

  it("exige el teléfono aunque se indique email", () => {
    const parsed = vagoFormSchema.safeParse({
      nombre: "Ana",
      apellido: "Lopez",
      email: "ana@mail.com",
      telefono: "",
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) {
      return;
    }
    expect(
      parsed.error.issues.some((issue) => issue.path[0] === "telefono" && issue.message === TELEFONO_REQUERIDO_MESSAGE),
    ).toBe(true);
  });

  it("no exige email", () => {
    const parsed = vagoFormSchema.safeParse({ nombre: "Ana", apellido: "Lopez", telefono: "7000-1111" });
    expect(parsed.success).toBe(true);
  });

  it("rechaza un teléfono que no es numérico", () => {
    const parsed = vagoFormSchema.safeParse({
      nombre: "Ana",
      apellido: "Lopez",
      email: "",
      telefono: "ana@mail.com",
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) {
      return;
    }
    expect(parsed.error.issues.some((issue) => issue.path[0] === "telefono" && issue.message === "Teléfono inválido")).toBe(true);
  });
});

vi.mock("@/services/firebase", () => ({
  db: {},
}));

vi.mock("firebase/firestore", () => ({
  addDoc: vi.fn(),
  collection: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  serverTimestamp: vi.fn(() => "ts"),
  startAfter: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getCountFromServer: vi.fn(),
}));

describe("servicios manuales", () => {
  it("crea un vago con email opcional y campos normalizados", async () => {
    const firestore = await import("firebase/firestore");
    vi.mocked(firestore.getDocs).mockResolvedValue({ docs: [] } as never);
    vi.mocked(firestore.addDoc).mockResolvedValue({ id: "vago-1" } as never);
    const { vagosService } = await import("@/services/vagosService");
    await vagosService.create({
      nombre: "Ana",
      apellido: "Lopez",
      telefono: "70001111",
      activo: true,
      creadoPor: "admin",
    });
    expect(firestore.addDoc).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({
        nombre: "Ana",
        telefonoNormalizado: "70001111",
        activo: true,
      }),
    );
  });

  it("inscribe un vago existente sin exigir email", async () => {
    const firestore = await import("firebase/firestore");
    vi.mocked(firestore.getCountFromServer).mockResolvedValue({ data: () => ({ count: 0 }) } as never);
    vi.mocked(firestore.getDocs).mockResolvedValue({ empty: true, docs: [] } as never);
    vi.mocked(firestore.addDoc).mockResolvedValue({ id: "ins-1" } as never);
    const { inscripcionesService } = await import("@/services/inscripcionesService");
    const id = await inscripcionesService.createForTour(
      "tour-1",
      {
        id: "vago-1",
        nombre: "Ana",
        apellido: "Lopez",
        telefono: "70001111",
        activo: true,
        creadoEn: new Date(),
        creadoPor: "admin",
      },
      0,
      "admin",
      10,
      { canViewFinancials: true },
    );
    expect(id).toBe("ins-1");
    expect(firestore.addDoc).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({
        vagoId: "vago-1",
        montoTotal: 0,
        estadoPago: "pendiente",
      }),
    );
  });
});
