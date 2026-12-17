// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { OpcionesPago } from "@/types/opcionesPago.types";
import { OpcionesPagoSection } from "./OpcionesPagoSection";

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

vi.mock("@/services/registroLinkService", () => ({
  registroLinkService: { registrarPreferenciaPago: vi.fn().mockResolvedValue(undefined) },
}));

afterEach(cleanup);

const base: OpcionesPago = { montoTotal: 30, conceptoSugerido: "Cascada - tu nombre completo", cuentas: [] };

describe("OpcionesPagoSection", () => {
  it("sin métodos disponibles muestra el mensaje de contacto", () => {
    render(<OpcionesPagoSection opciones={base} token="t" />);
    expect(screen.getByText(/Te contactaremos por WhatsApp/i)).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("solo muestra los métodos con datos", () => {
    render(
      <OpcionesPagoSection
        opciones={{ ...base, linkPagoWompi: "https://checkout.wompi.sv/l/x", instruccionesEfectivo: "En oficina" }}
        token="t"
      />,
    );
    expect(screen.getByRole("radio", { name: /tarjeta/i })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /efectivo/i })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /transferencia/i })).toBeNull();
  });

  it("al elegir tarjeta ofrece un enlace seguro a Wompi", () => {
    render(<OpcionesPagoSection opciones={{ ...base, linkPagoWompi: "https://checkout.wompi.sv/l/x" }} token="t" />);
    fireEvent.click(screen.getByRole("radio", { name: /tarjeta/i }));
    const enlace = screen.getByRole("link", { name: /ir a pagar con wompi/i });
    expect(enlace.getAttribute("href")).toBe("https://checkout.wompi.sv/l/x");
    expect(enlace.getAttribute("rel")).toContain("noopener");
  });

  it("al elegir transferencia abre el modal con las cuentas", () => {
    render(
      <OpcionesPagoSection
        opciones={{
          ...base,
          cuentas: [{ banco: "Agrícola", titular: "Patagonia", tipoCuenta: "corriente", numeroCuenta: "987654" }],
        }}
        token="t"
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: /transferencia/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("987654")).toBeTruthy();
  });
});
