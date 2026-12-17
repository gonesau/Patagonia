// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Inscripcion } from "@/types/inscripcion.types";
import { VagosInscritosPanel } from "./VagosInscritosPanel";

vi.mock("@/services/notificacionesService", () => ({
  notificacionesService: { sendManualReminder: vi.fn(), sendPhotosLink: vi.fn() },
}));
vi.mock("@/services/vagosService", () => ({ vagosService: { getById: vi.fn() } }));

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

afterEach(cleanup);

const paidInscripcion: Inscripcion = {
  id: "insc1",
  vagoId: "vago1",
  vagoNombre: "Ana Pérez",
  estado: "confirmado",
  montoTotal: 100,
  montoPagado: 40,
  estadoPago: "parcial",
};

const neutralInscripcion: Inscripcion = { ...paidInscripcion, montoTotal: 0, montoPagado: 0, estadoPago: "pendiente" };

function renderPanel(options: { canViewFinancial: boolean; isReadOnly?: boolean; inscripcion?: Inscripcion }) {
  return render(
    <VagosInscritosPanel
      canViewFinancial={options.canViewFinancial}
      inscripciones={[options.inscripcion ?? paidInscripcion]}
      isExportingPdf={false}
      isReadOnly={options.isReadOnly ?? false}
      onDesinscribir={vi.fn().mockResolvedValue(undefined)}
      onEditarMonto={vi.fn()}
      onExportarPdf={vi.fn().mockResolvedValue(undefined)}
      onRegistrarDevolucion={vi.fn()}
      onRegistrarPago={vi.fn()}
      onReloadTour={vi.fn().mockResolvedValue(undefined)}
      tourId="tour1"
    />,
  );
}

describe("VagosInscritosPanel", () => {
  describe("without financial access", () => {
    it("does not render the financial columns", () => {
      renderPanel({ canViewFinancial: false, inscripcion: neutralInscripcion });

      expect(screen.getByRole("columnheader", { name: "Nombre" })).toBeTruthy();
      expect(screen.queryByRole("columnheader", { name: "Total" })).toBeNull();
      expect(screen.queryByRole("columnheader", { name: "Pagado" })).toBeNull();
      expect(screen.queryByRole("columnheader", { name: "Pendiente" })).toBeNull();
    });

    it("does not render any amount", () => {
      renderPanel({ canViewFinancial: false, inscripcion: neutralInscripcion });

      expect(screen.queryByText(/\$\d/)).toBeNull();
      expect(screen.queryByText("Monto por definir")).toBeNull();
    });

    it("does not offer payment, refund or amount buttons", () => {
      renderPanel({ canViewFinancial: false });

      expect(screen.queryByRole("button", { name: "Registrar pago" })).toBeNull();
      expect(screen.queryByRole("button", { name: /monto/i })).toBeNull();
      expect(screen.queryByRole("button", { name: "Devolver" })).toBeNull();
    });

    it("still lets a writer remove the registration", () => {
      renderPanel({ canViewFinancial: false });

      expect(screen.getByRole("button", { name: "Desinscribir a Ana Pérez" })).toBeTruthy();
    });
  });

  describe("with financial access", () => {
    it("renders the financial columns and amounts", () => {
      renderPanel({ canViewFinancial: true });

      expect(screen.getByRole("columnheader", { name: "Total" })).toBeTruthy();
      expect(screen.getByRole("columnheader", { name: "Pagado" })).toBeTruthy();
      expect(screen.getByRole("columnheader", { name: "Pendiente" })).toBeTruthy();
      expect(screen.getByText("$100.00")).toBeTruthy();
      expect(screen.getByText("$40.00")).toBeTruthy();
      expect(screen.getByText("$60.00")).toBeTruthy();
    });

    it("offers payment, amount and refund buttons", () => {
      renderPanel({ canViewFinancial: true });

      expect(screen.getByRole("button", { name: "Registrar pago" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Editar monto" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Devolver" })).toBeTruthy();
    });

    it("asks to define the amount when none was agreed", () => {
      renderPanel({ canViewFinancial: true, inscripcion: neutralInscripcion });

      expect(screen.getByText("Monto por definir")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Definir monto" })).toBeTruthy();
    });

    it("hides every money action when the panel is read-only", () => {
      renderPanel({ canViewFinancial: true, isReadOnly: true });

      expect(screen.getByRole("columnheader", { name: "Total" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Registrar pago" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Editar monto" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Devolver" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Desinscribir a Ana Pérez" })).toBeNull();
    });
  });

  describe("read-only panel", () => {
    it("removes the selection column and bulk export", () => {
      renderPanel({ canViewFinancial: false, isReadOnly: true, inscripcion: neutralInscripcion });

      expect(screen.queryByRole("checkbox", { name: "Seleccionar todos" })).toBeNull();
      expect(screen.queryByRole("checkbox", { name: "Seleccionar a Ana Pérez" })).toBeNull();
      expect(screen.queryByRole("button", { name: /exportar listado pdf/i })).toBeNull();
      expect(screen.getAllByRole("columnheader")).toHaveLength(5);
    });

    it("keeps the selection column for writers", () => {
      renderPanel({ canViewFinancial: false, inscripcion: neutralInscripcion });

      expect(screen.getByRole("checkbox", { name: "Seleccionar todos" })).toBeTruthy();
      expect(screen.getByRole("checkbox", { name: "Seleccionar a Ana Pérez" })).toBeTruthy();
    });
  });
});
