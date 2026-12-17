// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Vago } from "@/types/vago.types";

const mocks = vi.hoisted(() => ({
  usePermissions: vi.fn(),
  listPage: vi.fn(),
  listPageAssignedToGuia: vi.fn(),
  listByVagoId: vi.fn(),
  getTourById: vi.fn(),
  getProfile: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ profile: mocks.getProfile() }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: mocks.usePermissions }));
vi.mock("@/services/vagosService", () => ({
  vagosService: {
    listPage: mocks.listPage,
    listPageAssignedToGuia: mocks.listPageAssignedToGuia,
    create: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock("@/services/nivelesExperienciaService", () => ({
  nivelesExperienciaService: { listActive: vi.fn().mockResolvedValue([]) },
}));
vi.mock("@/services/relacionesEmergenciaService", () => ({
  relacionesEmergenciaService: { listActive: vi.fn().mockResolvedValue([]) },
}));
vi.mock("@/services/inscripcionesVagoService", () => ({
  inscripcionesVagoService: { listByVagoId: mocks.listByVagoId },
}));
vi.mock("@/services/toursService", () => ({ toursService: { getById: mocks.getTourById } }));
vi.mock("@/services/softDeleteFeedback", () => ({ softDeleteWithUndo: vi.fn() }));
vi.mock("@/services/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

import { VagosPage } from "./VagosPage";

const ana: Vago = {
  id: "v1",
  nombre: "Ana",
  apellido: "Pérez",
  activo: true,
  creadoEn: new Date("2026-01-01"),
  creadoPor: "u1",
};

interface PermissionsOptions {
  isRestricted?: boolean;
  isFinancialViewer?: boolean;
  isWriter?: boolean;
}

function mockPermissions({ isRestricted = false, isFinancialViewer = false, isWriter = false }: PermissionsOptions) {
  mocks.usePermissions.mockReturnValue({
    can: (action: string) => action === "view" || isWriter,
    canViewFinancial: isFinancialViewer,
    restrictsAssignedTours: isRestricted,
  });
}

async function renderLoadedPage() {
  render(<VagosPage />);
  await screen.findByText("Ana Pérez");
}

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getProfile.mockReturnValue({ id: "u1", email: "u1@test.com", guiaId: "g1" });
  mocks.listPage.mockResolvedValue({ items: [ana] });
  mocks.listPageAssignedToGuia.mockResolvedValue({ items: [ana] });
  mocks.listByVagoId.mockResolvedValue([]);
  mocks.getTourById.mockResolvedValue(null);
});

afterEach(cleanup);

describe("VagosPage with a role restricted to assigned tours", () => {
  beforeEach(() => mockPermissions({ isRestricted: true, isWriter: true }));

  it("lists only the vagos of the guide's assigned tours", async () => {
    await renderLoadedPage();

    expect(mocks.listPageAssignedToGuia).toHaveBeenCalledWith("g1", expect.objectContaining({ pageSize: 20 }));
    expect(mocks.listPage).not.toHaveBeenCalled();
  });

  it("offers no create, edit or delete actions even if the role document still grants them", async () => {
    await renderLoadedPage();

    expect(screen.queryByRole("button", { name: "Agregar vago" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Desactivar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ver detalles" })).toBeTruthy();
  });

  it("explains that the history is unavailable without querying across tours", async () => {
    await renderLoadedPage();

    fireEvent.click(screen.getByRole("button", { name: "Historial de Ana Pérez" }));

    expect(await screen.findByText(/no está disponible para tu rol/i)).toBeTruthy();
    expect(mocks.listByVagoId).not.toHaveBeenCalled();
  });
});

describe("VagosPage with a restricted role and no linked guide", () => {
  it("never falls back to the unrestricted listing", async () => {
    mockPermissions({ isRestricted: true });
    mocks.getProfile.mockReturnValue({ id: "u1", email: "u1@test.com" });
    mocks.listPageAssignedToGuia.mockResolvedValue({ items: [] });

    render(<VagosPage />);

    await screen.findByText("No hay vagos registrados.");
    expect(mocks.listPageAssignedToGuia).toHaveBeenCalledWith("", expect.anything());
    expect(mocks.listPage).not.toHaveBeenCalled();
  });
});

describe("VagosPage with an unrestricted role", () => {
  it("lists the whole catalog and shows the write actions to a writer", async () => {
    mockPermissions({ isWriter: true, isFinancialViewer: true });

    await renderLoadedPage();

    expect(mocks.listPage).toHaveBeenCalled();
    expect(mocks.listPageAssignedToGuia).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Agregar vago" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Editar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Desactivar" })).toBeTruthy();
  });

  it("hides the write actions from a viewer", async () => {
    mockPermissions({});

    await renderLoadedPage();

    expect(screen.queryByRole("button", { name: "Agregar vago" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Desactivar" })).toBeNull();
  });

  it("loads the history across tours for a finance viewer", async () => {
    mockPermissions({ isFinancialViewer: true });
    mocks.listByVagoId.mockResolvedValue([
      {
        tourId: "tour1",
        inscripcion: { montoTotal: 100, montoPagado: 40, estadoPago: "parcial" },
      },
    ]);
    mocks.getTourById.mockResolvedValue({ nombre: "Cascada", fechaInicio: new Date("2026-03-01") });
    await renderLoadedPage();

    fireEvent.click(screen.getByRole("button", { name: "Historial de Ana Pérez" }));

    await waitFor(() => expect(screen.getByText("Cascada")).toBeTruthy());
    expect(mocks.listByVagoId).toHaveBeenCalledWith("v1");
    expect(screen.getByText("parcial")).toBeTruthy();
  });

  it("does not query the history for a role without finance access", async () => {
    mockPermissions({ isFinancialViewer: false });
    await renderLoadedPage();

    fireEvent.click(screen.getByRole("button", { name: "Historial de Ana Pérez" }));

    expect(await screen.findByText(/no está disponible para tu rol/i)).toBeTruthy();
    expect(mocks.listByVagoId).not.toHaveBeenCalled();
  });
});
