// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CuentasBancariasModal } from "./CuentasBancariasModal";

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

const opciones = {
  montoTotal: 25,
  conceptoSugerido: "Cascada - tu nombre completo",
  cuentas: [{ banco: "Agrícola", titular: "Patagonia SA", tipoCuenta: "ahorro" as const, numeroCuenta: "123-456789" }],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CuentasBancariasModal", () => {
  it("copia el número de cuenta al portapapeles y lo confirma", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    render(<CuentasBancariasModal isOpen opciones={opciones} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /copiar número de cuenta/i }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("123-456789"));
    expect(await screen.findByText("Copiado al portapapeles")).toBeTruthy();
  });

  it("avisa cuando el navegador impide copiar", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    document.execCommand = vi.fn().mockReturnValue(false);

    render(<CuentasBancariasModal isOpen opciones={opciones} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /copiar número de cuenta/i }));

    expect(await screen.findByText(/No pudimos copiar/i)).toBeTruthy();
  });

  it("no se renderiza cerrado", () => {
    render(<CuentasBancariasModal isOpen={false} opciones={opciones} onClose={vi.fn()} />);
    expect(screen.queryByText("Agrícola")).toBeNull();
  });
});
